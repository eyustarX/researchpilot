"""Literature Discovery Agent (owned by Samuel Nigussie).

Retrieves academic publications from OpenAlex, Crossref, and arXiv,
normalizes metadata into the frozen PaperRecord schema, deduplicates by DOI
and normalized title while keeping the richest record, and caps results for
downstream evidence extraction.
"""

from __future__ import annotations

from collections.abc import Sequence
from concurrent.futures import ThreadPoolExecutor
import hashlib
import html
import logging
import os
import re
import time
from typing import Any, Literal
import unicodedata
import xml.etree.ElementTree as ET

import httpx
from pydantic import BaseModel, Field

from app.agents.state import ResearchState

try:
    from dotenv import load_dotenv

    load_dotenv()
except ImportError:  # pragma: no cover - optional in minimal test environments
    pass

logger = logging.getLogger(__name__)

OPENALEX_API_URL = "https://api.openalex.org/works"
CROSSREF_API_URL = "https://api.crossref.org/works"
ARXIV_API_URL = "https://export.arxiv.org/api/query"

DEFAULT_TIMEOUT_SECONDS = 30.0
DEFAULT_CONNECT_TIMEOUT_SECONDS = 10.0
MAX_RETRIES = 2
MAX_RETRY_AFTER_SECONDS = 3.0
DEFAULT_PER_SOURCE_LIMIT = 8
DEFAULT_MAX_PAPERS = 12
DEFAULT_MAX_QUERIES = 4

PLACEHOLDER_EMAILS = {"", "your_team_email@example.com", "you@example.com"}
RETRYABLE_STATUS_CODES = {429, 500, 502, 503, 504}

_ARXIV_ATOM_NS = {
    "atom": "http://www.w3.org/2005/Atom",
    "arxiv": "http://arxiv.org/schemas/atom",
}

_HTML_TAG_RE = re.compile(r"<[^>]+>")
_DOI_PREFIX_RE = re.compile(
    r"^(?:https?://(?:dx\.)?doi\.org/|doi:)\s*",
    re.IGNORECASE,
)
_NON_ALNUM_RE = re.compile(r"[^\w\s]+", re.UNICODE)
_WHITESPACE_RE = re.compile(r"\s+")
_ARXIV_VERSION_RE = re.compile(r"v\d+$", re.IGNORECASE)
_STOPWORDS = frozenset(
    {
        "a",
        "an",
        "and",
        "are",
        "as",
        "at",
        "be",
        "by",
        "can",
        "do",
        "for",
        "from",
        "how",
        "in",
        "into",
        "is",
        "of",
        "on",
        "or",
        "that",
        "the",
        "their",
        "to",
        "using",
        "what",
        "when",
        "where",
        "which",
        "with",
    }
)


class PaperRecord(BaseModel):
    """Normalized publication schema matching docs/contracts.md."""

    paper_id: str = Field(..., min_length=1)
    title: str = Field(..., min_length=1)
    authors: list[str] = Field(default_factory=list)
    year: int | None = None
    venue: str | None = None
    source: Literal["openalex", "crossref", "arxiv"]
    doi: str | None = None
    url: str | None = None
    abstract: str | None = None


def _get_polite_email(email: str | None = None) -> str | None:
    """Return a valid contact email for OpenAlex/Crossref polite pools."""
    candidate = email if email is not None else (
        os.getenv("OPENALEX_EMAIL") or os.getenv("CROSSREF_MAILTO") or ""
    )
    cleaned = candidate.strip()
    if cleaned.lower() in PLACEHOLDER_EMAILS or "@" not in cleaned:
        return None
    return cleaned


def _build_user_agent(email: str | None = None) -> str:
    """Build a descriptive User-Agent header for academic API requests."""
    if email:
        return f"ResearchPilot/0.1 (mailto:{email})"
    return "ResearchPilot/0.1 (https://github.com/eyustarX/researchpilot)"


def _build_default_client() -> httpx.Client:
    """Create a configured httpx.Client with safe timeouts and short keepalive."""
    return httpx.Client(
        timeout=httpx.Timeout(
            DEFAULT_TIMEOUT_SECONDS,
            connect=DEFAULT_CONNECT_TIMEOUT_SECONDS,
        ),
        limits=httpx.Limits(keepalive_expiry=5.0),
        follow_redirects=True,
    )


def clean_text(raw_text: str | None) -> str | None:
    """Strip markup tags, unescape HTML entities, and normalize whitespace."""
    if not raw_text or not isinstance(raw_text, str):
        return None
    unescaped = html.unescape(raw_text)
    stripped = _HTML_TAG_RE.sub(" ", unescaped)
    collapsed = _WHITESPACE_RE.sub(" ", stripped).strip()
    return collapsed or None


def _clean_abstract(raw_abstract: str | None) -> str | None:
    """Clean abstract text and remove leading Crossref 'Abstract' title artifacts."""
    cleaned = clean_text(raw_abstract)
    if not cleaned:
        return None
    cleaned = re.sub(r"^abstract\s*[:.\-]?\s+", "", cleaned, flags=re.IGNORECASE).strip()
    return cleaned or None


def normalize_doi(raw_doi: str | None) -> str | None:
    """Normalize a DOI string by stripping URL/scheme prefixes and lowercasing."""
    if not raw_doi or not isinstance(raw_doi, str):
        return None
    cleaned = _DOI_PREFIX_RE.sub("", raw_doi.strip()).strip().lower()
    return cleaned or None


def normalize_title(title: str | None) -> str:
    """Normalize a publication title for case- and punctuation-insensitive dedup."""
    cleaned = clean_text(title) or ""
    if not cleaned:
        return ""
    unicode_norm = unicodedata.normalize("NFKC", cleaned).lower()
    alnum_only = _NON_ALNUM_RE.sub(" ", unicode_norm)
    collapsed = _WHITESPACE_RE.sub(" ", alnum_only).strip()
    return collapsed or unicode_norm.strip()


def reconstruct_openalex_abstract(inverted_index: Any) -> str | None:
    """Reconstruct plain-text abstract from OpenAlex's inverted word-position index."""
    if not isinstance(inverted_index, dict) or not inverted_index:
        return None

    positioned_words: list[tuple[int, str]] = []
    for word, positions in inverted_index.items():
        if not isinstance(word, str) or not isinstance(positions, list):
            continue
        for pos in positions:
            if isinstance(pos, int) and pos >= 0:
                positioned_words.append((pos, word))

    if not positioned_words:
        return None

    positioned_words.sort(key=lambda item: item[0])
    reconstructed = " ".join(word for _, word in positioned_words)
    return _clean_abstract(reconstructed)


def _extract_arxiv_id(raw_id: str | None) -> str | None:
    """Extract canonical arXiv identifier (without version suffix) from an entry ID/URL."""
    if not raw_id or not isinstance(raw_id, str):
        return None
    text = raw_id.strip()
    if not text:
        return None
    if "/abs/" in text:
        text = text.split("/abs/", 1)[1]
    elif text.lower().startswith("arxiv:"):
        text = text.split(":", 1)[1]
    text = text.strip().strip("/")
    text = _ARXIV_VERSION_RE.sub("", text)
    return text or None


def _build_paper_id(
    source: str,
    doi: str | None,
    title: str,
    external_id: str | None = None,
) -> str:
    """Build deterministic paper_id matching docs/contracts.md."""
    if doi:
        return f"doi:{doi}"
    if external_id:
        return f"{source}:{external_id}"
    digest = hashlib.sha256(normalize_title(title).encode("utf-8")).hexdigest()[:12]
    return f"{source}:{digest}"


def _coerce_year(value: Any) -> int | None:
    """Safely parse a plausible 4-digit publication year."""
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value if 1000 <= value <= 2100 else None
    if isinstance(value, str):
        match = re.search(r"\b(1\d{3}|20\d{2}|2100)\b", value)
        if match:
            return int(match.group(1))
    return None


def _request_with_retries(
    client: httpx.Client,
    url: str,
    *,
    params: dict[str, Any],
    headers: dict[str, str],
    max_retries: int = MAX_RETRIES,
) -> httpx.Response:
    """Execute a GET request with bounded retries for rate limits and transient errors."""
    last_exc: Exception | None = None

    for attempt in range(max_retries + 1):
        try:
            response = client.get(url, params=params, headers=headers)
            if response.status_code in RETRYABLE_STATUS_CODES and attempt < max_retries:
                retry_after_raw = response.headers.get("Retry-After", "")
                try:
                    delay = float(retry_after_raw)
                except ValueError:
                    delay = 0.5 * (2**attempt)
                delay = max(0.1, min(delay, MAX_RETRY_AFTER_SECONDS))
                logger.warning(
                    "HTTP %s from %s; retrying in %.2fs (attempt %d/%d).",
                    response.status_code,
                    url,
                    delay,
                    attempt + 1,
                    max_retries,
                )
                time.sleep(delay)
                continue

            response.raise_for_status()
            return response
        except (httpx.TimeoutException, httpx.TransportError, httpx.HTTPStatusError) as exc:
            last_exc = exc
            if isinstance(exc, httpx.HTTPStatusError):
                status_code = exc.response.status_code
                if status_code not in RETRYABLE_STATUS_CODES or attempt >= max_retries:
                    raise
            elif attempt >= max_retries:
                raise

            delay = min(0.5 * (2**attempt), MAX_RETRY_AFTER_SECONDS)
            logger.warning(
                "Request error on %s (%s); retrying in %.2fs (attempt %d/%d).",
                url,
                exc,
                delay,
                attempt + 1,
                max_retries,
            )
            time.sleep(delay)

    assert last_exc is not None  # pragma: no cover
    raise last_exc


def normalize_openalex_work(work: dict[str, Any]) -> PaperRecord | None:
    """Convert a single OpenAlex work JSON object into a PaperRecord."""
    if not isinstance(work, dict):
        return None

    title = clean_text(work.get("title") or work.get("display_name"))
    if not title:
        return None

    doi = normalize_doi(work.get("doi"))

    authors: list[str] = []
    for authorship in work.get("authorships") or []:
        if not isinstance(authorship, dict):
            continue
        author_obj = authorship.get("author") or {}
        if isinstance(author_obj, dict):
            name = clean_text(author_obj.get("display_name"))
            if name:
                authors.append(name)

    primary_location = work.get("primary_location") or {}
    source_obj = primary_location.get("source") if isinstance(primary_location, dict) else {}
    venue = (
        clean_text(source_obj.get("display_name"))
        if isinstance(source_obj, dict)
        else None
    )

    landing_url = (
        clean_text(primary_location.get("landing_page_url"))
        if isinstance(primary_location, dict)
        else None
    )
    openalex_id_url = clean_text(work.get("id"))
    openalex_short_id = (
        openalex_id_url.rstrip("/").rsplit("/", 1)[-1] if openalex_id_url else None
    )

    url = f"https://doi.org/{doi}" if doi else (landing_url or openalex_id_url)
    abstract = reconstruct_openalex_abstract(work.get("abstract_inverted_index"))
    year = _coerce_year(work.get("publication_year"))
    paper_id = _build_paper_id("openalex", doi, title, external_id=openalex_short_id)

    return PaperRecord(
        paper_id=paper_id,
        title=title,
        authors=authors,
        year=year,
        venue=venue,
        source="openalex",
        doi=doi,
        url=url,
        abstract=abstract,
    )


def search_openalex(
    query: str,
    *,
    limit: int = DEFAULT_PER_SOURCE_LIMIT,
    client: httpx.Client | None = None,
    email: str | None = None,
) -> list[PaperRecord]:
    """Search OpenAlex Works API and return normalized PaperRecord objects."""
    cleaned_query = " ".join(query.split()).strip()
    if not cleaned_query or limit <= 0:
        return []

    polite_email = _get_polite_email(email)
    params: dict[str, Any] = {
        "search": cleaned_query,
        "per-page": limit,
        "select": (
            "id,doi,title,display_name,publication_year,"
            "primary_location,authorships,abstract_inverted_index"
        ),
    }
    if polite_email:
        params["mailto"] = polite_email

    headers = {"User-Agent": _build_user_agent(polite_email)}

    own_client = client is None
    http_client = client or _build_default_client()
    try:
        response = _request_with_retries(
            http_client, OPENALEX_API_URL, params=params, headers=headers
        )
        payload = response.json()
    finally:
        if own_client:
            http_client.close()

    results = payload.get("results") if isinstance(payload, dict) else []
    records: list[PaperRecord] = []
    for work in results or []:
        record = normalize_openalex_work(work)
        if record is not None:
            records.append(record)
    return records


def _extract_crossref_year(item: dict[str, Any]) -> int | None:
    """Extract publication year from Crossref's nested date-parts structures."""
    for field in ("published-print", "published-online", "published", "issued", "created"):
        section = item.get(field)
        if not isinstance(section, dict):
            continue
        date_parts = section.get("date-parts")
        if isinstance(date_parts, list) and date_parts and isinstance(date_parts[0], list):
            if date_parts[0]:
                year = _coerce_year(date_parts[0][0])
                if year is not None:
                    return year
    return None


def normalize_crossref_item(item: dict[str, Any]) -> PaperRecord | None:
    """Convert a single Crossref work item into a PaperRecord."""
    if not isinstance(item, dict):
        return None

    raw_titles = item.get("title")
    raw_title = raw_titles[0] if isinstance(raw_titles, list) and raw_titles else raw_titles
    title = clean_text(raw_title)
    if not title:
        return None

    doi = normalize_doi(item.get("DOI"))

    authors: list[str] = []
    for author in item.get("author") or []:
        if not isinstance(author, dict):
            continue
        given = clean_text(author.get("given"))
        family = clean_text(author.get("family"))
        if given and family:
            authors.append(f"{given} {family}")
        elif family:
            authors.append(family)
        elif given:
            authors.append(given)
        else:
            org_name = clean_text(author.get("name"))
            if org_name:
                authors.append(org_name)

    venue = None
    for venue_key in ("container-title", "short-container-title"):
        raw_venue = item.get(venue_key)
        if isinstance(raw_venue, list) and raw_venue:
            venue = clean_text(raw_venue[0])
        elif isinstance(raw_venue, str):
            venue = clean_text(raw_venue)
        if venue:
            break
    if not venue:
        venue = clean_text(item.get("publisher"))

    url = f"https://doi.org/{doi}" if doi else clean_text(item.get("URL"))
    abstract = _clean_abstract(item.get("abstract"))
    year = _extract_crossref_year(item)
    paper_id = _build_paper_id("crossref", doi, title)

    return PaperRecord(
        paper_id=paper_id,
        title=title,
        authors=authors,
        year=year,
        venue=venue,
        source="crossref",
        doi=doi,
        url=url,
        abstract=abstract,
    )


def search_crossref(
    query: str,
    *,
    limit: int = DEFAULT_PER_SOURCE_LIMIT,
    client: httpx.Client | None = None,
    email: str | None = None,
) -> list[PaperRecord]:
    """Search Crossref Works API and return normalized PaperRecord objects."""
    cleaned_query = " ".join(query.split()).strip()
    if not cleaned_query or limit <= 0:
        return []

    polite_email = _get_polite_email(email)
    params: dict[str, Any] = {
        "query": cleaned_query,
        "rows": limit,
        "select": (
            "DOI,title,author,container-title,short-container-title,publisher,"
            "published-print,published-online,published,issued,created,URL,abstract"
        ),
    }
    if polite_email:
        params["mailto"] = polite_email

    headers = {"User-Agent": _build_user_agent(polite_email)}

    own_client = client is None
    http_client = client or _build_default_client()
    try:
        response = _request_with_retries(
            http_client, CROSSREF_API_URL, params=params, headers=headers
        )
        payload = response.json()
    finally:
        if own_client:
            http_client.close()

    message = payload.get("message") if isinstance(payload, dict) else {}
    items = message.get("items") if isinstance(message, dict) else []
    records: list[PaperRecord] = []
    for item in items or []:
        record = normalize_crossref_item(item)
        if record is not None:
            records.append(record)
    return records


def _format_arxiv_query(query: str) -> str:
    """Format a plain-text search query into a clean arXiv search_query expression."""
    cleaned = _NON_ALNUM_RE.sub(" ", query).strip()
    tokens = [tok for tok in cleaned.split() if tok.lower() not in _STOPWORDS]
    if not tokens:
        tokens = cleaned.split()
    selected = tokens[:6]
    if not selected:
        return ""
    return " AND ".join(f"all:{tok}" for tok in selected)


def parse_arxiv_feed(xml_text: str) -> list[PaperRecord]:
    """Parse an arXiv Atom XML response into normalized PaperRecord objects."""
    if not xml_text or not xml_text.strip():
        return []

    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError as exc:
        logger.warning("Failed to parse arXiv XML feed: %s", exc)
        return []

    records: list[PaperRecord] = []
    for entry in root.findall("atom:entry", _ARXIV_ATOM_NS):
        raw_id = entry.findtext("atom:id", default="", namespaces=_ARXIV_ATOM_NS)
        if "arxiv.org/api/errors" in raw_id:
            continue

        title = clean_text(
            entry.findtext("atom:title", default="", namespaces=_ARXIV_ATOM_NS)
        )
        if not title or title.lower() == "error":
            continue

        arxiv_id = _extract_arxiv_id(raw_id)
        raw_doi = entry.findtext("arxiv:doi", default="", namespaces=_ARXIV_ATOM_NS)
        doi = normalize_doi(raw_doi)

        authors: list[str] = []
        for author_el in entry.findall("atom:author", _ARXIV_ATOM_NS):
            name = clean_text(
                author_el.findtext("atom:name", default="", namespaces=_ARXIV_ATOM_NS)
            )
            if name:
                authors.append(name)

        published = entry.findtext("atom:published", default="", namespaces=_ARXIV_ATOM_NS)
        year = _coerce_year(published)

        journal_ref = clean_text(
            entry.findtext("arxiv:journal_ref", default="", namespaces=_ARXIV_ATOM_NS)
        )
        venue = journal_ref or "arXiv"

        abstract = _clean_abstract(
            entry.findtext("atom:summary", default="", namespaces=_ARXIV_ATOM_NS)
        )

        alt_url = None
        for link_el in entry.findall("atom:link", _ARXIV_ATOM_NS):
            if link_el.attrib.get("rel") == "alternate":
                alt_url = clean_text(link_el.attrib.get("href"))
                if alt_url:
                    break

        url = alt_url or (
            f"https://arxiv.org/abs/{arxiv_id}"
            if arxiv_id
            else (f"https://doi.org/{doi}" if doi else None)
        )
        paper_id = _build_paper_id("arxiv", doi, title, external_id=arxiv_id)

        records.append(
            PaperRecord(
                paper_id=paper_id,
                title=title,
                authors=authors,
                year=year,
                venue=venue,
                source="arxiv",
                doi=doi,
                url=url,
                abstract=abstract,
            )
        )

    return records


def search_arxiv(
    query: str,
    *,
    limit: int = DEFAULT_PER_SOURCE_LIMIT,
    client: httpx.Client | None = None,
    email: str | None = None,
) -> list[PaperRecord]:
    """Search arXiv Atom API and return normalized PaperRecord objects."""
    formatted_query = _format_arxiv_query(query)
    if not formatted_query or limit <= 0:
        return []

    polite_email = _get_polite_email(email)
    params: dict[str, Any] = {
        "search_query": formatted_query,
        "start": 0,
        "max_results": limit,
        "sortBy": "relevance",
        "sortOrder": "descending",
    }
    headers = {"User-Agent": _build_user_agent(polite_email)}

    own_client = client is None
    http_client = client or _build_default_client()
    try:
        response = _request_with_retries(
            http_client, ARXIV_API_URL, params=params, headers=headers
        )
        xml_text = response.text
    finally:
        if own_client:
            http_client.close()

    return parse_arxiv_feed(xml_text)


def _richness_score(record: PaperRecord) -> tuple[int, int, int]:
    """Score metadata completeness so deduplication retains the richest record."""
    score = 0
    if record.abstract:
        score += 100
    if record.doi:
        score += 20
    if record.authors:
        score += 10 + min(len(record.authors), 5)
    if record.year is not None:
        score += 5
    if record.venue:
        score += 5 if record.venue.lower() != "arxiv" else 3
    if record.url:
        score += 5

    abstract_len = len(record.abstract or "")
    source_priority = {"openalex": 3, "crossref": 2, "arxiv": 1}.get(record.source, 0)
    return (score, abstract_len, source_priority)


def _merge_records(existing: PaperRecord, incoming: PaperRecord) -> PaperRecord:
    """Merge two duplicate PaperRecords, retaining the richest metadata."""
    if _richness_score(incoming) > _richness_score(existing):
        primary, secondary = incoming, existing
    else:
        primary, secondary = existing, incoming

    merged_doi = primary.doi or secondary.doi
    merged_authors = primary.authors if primary.authors else secondary.authors
    merged_year = primary.year if primary.year is not None else secondary.year
    merged_venue = primary.venue or secondary.venue
    if (
        primary.venue
        and primary.venue.lower() == "arxiv"
        and secondary.venue
        and secondary.venue.lower() != "arxiv"
    ):
        merged_venue = secondary.venue

    merged_abstract = primary.abstract or secondary.abstract
    merged_url = primary.url or secondary.url

    merged_paper_id = primary.paper_id
    if merged_doi:
        merged_paper_id = f"doi:{merged_doi}"

    return PaperRecord(
        paper_id=merged_paper_id,
        title=primary.title,
        authors=merged_authors,
        year=merged_year,
        venue=merged_venue,
        source=primary.source,
        doi=merged_doi,
        url=merged_url,
        abstract=merged_abstract,
    )


def deduplicate_papers(
    papers: Sequence[PaperRecord | dict[str, Any]],
) -> list[PaperRecord]:
    """Deduplicate papers by normalized DOI and normalized lowercase title.

    When duplicates are found across APIs or queries, the richest metadata
    record (prioritizing entries with abstracts and DOIs) is retained and
    missing fields are backfilled from the duplicate.
    """
    deduped: list[PaperRecord] = []
    doi_to_idx: dict[str, int] = {}
    title_to_idx: dict[str, int] = {}

    for raw in papers:
        record = raw if isinstance(raw, PaperRecord) else PaperRecord.model_validate(raw)
        norm_doi = normalize_doi(record.doi)
        norm_title = normalize_title(record.title)

        if norm_doi and norm_doi != record.doi:
            record = record.model_copy(
                update={"doi": norm_doi, "paper_id": f"doi:{norm_doi}"}
            )

        match_idx: int | None = None
        if norm_doi and norm_doi in doi_to_idx:
            match_idx = doi_to_idx[norm_doi]
        elif norm_title and norm_title in title_to_idx:
            match_idx = title_to_idx[norm_title]

        if match_idx is None:
            idx = len(deduped)
            deduped.append(record)
            if norm_doi:
                doi_to_idx[norm_doi] = idx
            if norm_title:
                title_to_idx[norm_title] = idx
        else:
            merged = _merge_records(deduped[match_idx], record)
            deduped[match_idx] = merged
            if merged.doi:
                doi_to_idx[merged.doi] = match_idx
            if norm_doi:
                doi_to_idx[norm_doi] = match_idx
            merged_title_key = normalize_title(merged.title)
            if merged_title_key:
                title_to_idx[merged_title_key] = match_idx
            if norm_title:
                title_to_idx[norm_title] = match_idx

    return deduped


def _extract_keywords(text: str) -> set[str]:
    """Extract lowercase alphanumeric non-stopword tokens for relevance scoring."""
    normalized = normalize_title(text)
    return {
        tok
        for tok in normalized.split()
        if len(tok) > 2 and tok not in _STOPWORDS
    }


def rank_and_cap_papers(
    papers: Sequence[PaperRecord],
    *,
    question: str = "",
    search_queries: Sequence[str] = (),
    hit_counts: dict[str, int] | None = None,
    max_papers: int = DEFAULT_MAX_PAPERS,
) -> list[PaperRecord]:
    """Rank deduplicated papers by abstract presence, relevance, and completeness."""
    if max_papers <= 0:
        return []

    query_terms = _extract_keywords(question)
    for query in search_queries:
        query_terms.update(_extract_keywords(query))

    counts = hit_counts or {}

    def _score(paper: PaperRecord) -> tuple[int, float, int, int, int]:
        has_abstract = 1 if paper.abstract else 0
        text_terms = _extract_keywords(f"{paper.title} {paper.abstract or ''}")
        if query_terms:
            overlap = len(query_terms & text_terms) / len(query_terms)
        else:
            overlap = 0.0

        hits = counts.get(paper.paper_id, 1)
        if paper.doi:
            hits = max(hits, counts.get(f"doi:{paper.doi}", 1))

        richness = _richness_score(paper)[0]
        year_val = paper.year or 0
        return (has_abstract, round(overlap, 4), hits, richness, year_val)

    ranked = sorted(papers, key=_score, reverse=True)
    return ranked[:max_papers]


def _prepare_queries(
    question: str,
    search_queries: Sequence[str] | None,
    *,
    max_queries: int = DEFAULT_MAX_QUERIES,
) -> list[str]:
    """Deduplicate planner search queries, falling back to the user question."""
    raw_queries = list(search_queries or [])
    if not raw_queries and question.strip():
        raw_queries = [question.strip()]

    seen: set[str] = set()
    cleaned_queries: list[str] = []
    for raw in raw_queries:
        cleaned = " ".join(str(raw).split()).strip()
        if not cleaned:
            continue
        key = cleaned.lower()
        if key in seen:
            continue
        seen.add(key)
        cleaned_queries.append(cleaned)
        if len(cleaned_queries) >= max_queries:
            break

    if not cleaned_queries and question.strip():
        cleaned_queries.append(" ".join(question.split()).strip())

    return cleaned_queries


def discover_literature(
    question: str,
    search_queries: Sequence[str] | None = None,
    *,
    per_source_limit: int = DEFAULT_PER_SOURCE_LIMIT,
    max_papers: int = DEFAULT_MAX_PAPERS,
    client: httpx.Client | None = None,
    email: str | None = None,
) -> tuple[list[dict[str, Any]], list[str]]:
    """Query OpenAlex, Crossref, and arXiv, deduplicate, and return top PaperRecords."""
    queries = _prepare_queries(question, search_queries)
    if not queries:
        return [], []

    raw_papers: list[PaperRecord] = []
    hit_counts: dict[str, int] = {}
    warnings: list[str] = []

    sources = (
        ("openalex", search_openalex),
        ("crossref", search_crossref),
        ("arxiv", search_arxiv),
    )

    def _fetch_source(
        source_name: str,
        search_fn: Any,
        query: str,
        http_client: httpx.Client | None,
    ) -> tuple[str, list[PaperRecord], str | None]:
        try:
            batch = search_fn(
                query,
                limit=per_source_limit,
                client=http_client,
                email=email,
            )
            return source_name, batch, None
        except Exception as exc:  # noqa: BLE001 - continue if one API fails
            logger.warning(
                "Literature source '%s' failed for query %r: %s",
                source_name,
                query,
                exc,
            )
            return source_name, [], f"literature[{source_name}]: {exc}"

    for query in queries:
        if client is None:
            with ThreadPoolExecutor(max_workers=len(sources)) as executor:
                futures = [
                    executor.submit(_fetch_source, source_name, search_fn, query, None)
                    for source_name, search_fn in sources
                ]
                results = [future.result() for future in futures]
        else:
            results = [
                _fetch_source(source_name, search_fn, query, client)
                for source_name, search_fn in sources
            ]

        for _, batch, err in results:
            if err:
                warnings.append(err)
            for paper in batch:
                raw_papers.append(paper)
                hit_counts[paper.paper_id] = hit_counts.get(paper.paper_id, 0) + 1

    deduped = deduplicate_papers(raw_papers)
    top_papers = rank_and_cap_papers(
        deduped,
        question=question,
        search_queries=queries,
        hit_counts=hit_counts,
        max_papers=max_papers,
    )
    return [paper.model_dump() for paper in top_papers], warnings


def run_literature(
    state: ResearchState,
    *,
    client: httpx.Client | None = None,
) -> ResearchState:
    """Query OpenAlex, Crossref, and arXiv APIs and return deduplicated normalized papers."""
    question = str(state.get("question") or "").strip()
    search_queries = state.get("search_queries") or []
    existing_errors = list(state.get("errors") or [])

    papers, warnings = discover_literature(
        question=question,
        search_queries=search_queries,
        client=client,
    )

    result: ResearchState = {"papers": papers}
    if existing_errors or warnings:
        result["errors"] = existing_errors + warnings
    return result
