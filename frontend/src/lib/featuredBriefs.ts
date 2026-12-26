import type {
  ClaimRecord,
  ContradictionRecord,
  EvidenceMapResponse,
  ReportReference,
} from "@/lib/api";

export interface MethodologyRow {
  paper_id: string;
  ref_number: number;
  methodology: string;
  datasets: string[];
  limitations: string[];
}

export interface FeaturedBrief {
  slug: string;
  title: string;
  question: string;
  category: string;
  yearSpan: string;
  readMinutes: number;
  executive_summary: string;
  claims: ClaimRecord[];
  contradictions: ContradictionRecord[];
  research_gaps: string[];
  methodology_comparisons: MethodologyRow[];
  references: ReportReference[];
  evidence_map: EvidenceMapResponse;
}

export const FEATURED_CATEGORIES = [
  "All",
  "AI & Vision",
  "Clean Energy",
  "Climate",
  "Healthcare",
  "Agriculture",
  "Education",
] as const;

export const FEATURED_BRIEFS: FeaturedBrief[] = [
  {
    slug: "ml-road-damage-detection",
    title: "ML Road Damage Detection in Developing Regions",
    question:
      "How can machine learning improve road damage detection in developing countries?",
    category: "AI & Vision",
    yearSpan: "2020–2025",
    readMinutes: 5,
    executive_summary:
      "Lightweight object detectors such as quantized YOLO variants allow consumer smartphones to screen paved highways at substantially lower cost than dedicated laser-profiling vans. However, cross-country transfer degrades sharply on unpaved, gravel, and mixed-surface roads unless models are fine-tuned with small locally annotated samples, and nighttime/wet-weather evaluation remains scarce across published benchmarks.",
    claims: [
      {
        claim_id: "c1",
        statement:
          "Lightweight one-stage detectors deployed on mounted smartphones reduce routine road-inspection cost while maintaining strong F1 scores on paved corridors.",
        confidence: "high",
        citations: [
          { paper_id: "brief:road-1", stance: "supports", ref_number: 1 },
          { paper_id: "brief:road-2", stance: "supports", ref_number: 2 },
          { paper_id: "brief:road-4", stance: "supports", ref_number: 4 },
        ],
      },
      {
        claim_id: "c2",
        statement:
          "Zero-shot transfer from high-income paved road datasets drops noticeably on unpaved rural roads without local fine-tuning.",
        confidence: "moderate",
        citations: [
          { paper_id: "brief:road-3", stance: "supports", ref_number: 3 },
          { paper_id: "brief:road-1", stance: "contextual", ref_number: 1 },
        ],
      },
      {
        claim_id: "c3",
        statement:
          "Public benchmarks adequately capture nighttime glare, heavy rainfall, and mixed-surface streets typical of low-resource municipalities.",
        confidence: "low",
        citations: [
          { paper_id: "brief:road-3", stance: "contradicts", ref_number: 3 },
          { paper_id: "brief:road-4", stance: "contradicts", ref_number: 4 },
        ],
      },
    ],
    contradictions: [
      {
        topic: "Cross-region generalization without retraining",
        summary:
          "Benchmark evaluations on standardized paved datasets report high transfer stability, whereas field studies on rural and unpaved corridors document steep F1 drops unless local road images are added.",
        paper_ids: ["brief:road-1", "brief:road-3"],
      },
    ],
    research_gaps: [
      "Scarcity of open, labeled datasets for unpaved, gravel, and mixed-surface rural roads in Sub-Saharan Africa.",
      "Limited validation under nighttime illumination, rain, dust, and severe camera vibration.",
      "Inconsistent reporting of end-to-end smartphone battery draw, thermal throttling, and latency per kilometer.",
    ],
    methodology_comparisons: [
      {
        paper_id: "brief:road-1",
        ref_number: 1,
        methodology: "Multi-country dashcam dataset training with one-stage CNN detectors",
        datasets: ["Multi-region paved road imagery"],
        limitations: ["Dominated by paved urban roads", "Limited adverse weather frames"],
      },
      {
        paper_id: "brief:road-2",
        ref_number: 2,
        methodology: "Quantized mobile inference benchmark on consumer Android phones",
        datasets: ["Smartphone highway capture"],
        limitations: ["Single daylight corridor", "No long-term drift testing"],
      },
      {
        paper_id: "brief:road-3",
        ref_number: 3,
        methodology: "Domain-shift audit across rural vs. urban surface textures",
        datasets: ["Regional rural road survey"],
        limitations: ["Smaller annotation budget", "Only two geographic regions"],
      },
      {
        paper_id: "brief:road-4",
        ref_number: 4,
        methodology: "Active-learning pipeline for low-budget municipal inspection teams",
        datasets: ["Municipal street frames"],
        limitations: ["Manual GPS syncing required", "Limited crack severity grading"],
      },
    ],
    references: [
      {
        paper_id: "brief:road-1",
        number: 1,
        title: "Multi-National Crowdsourced Road Damage Benchmark Analysis",
        authors: ["Featured Brief Source A"],
        year: 2022,
        venue: "Curated Brief Summary",
        source: "curated",
      },
      {
        paper_id: "brief:road-2",
        number: 2,
        title: "Edge-Quantized Pavement Distress Detection on Mobile Devices",
        authors: ["Featured Brief Source B"],
        year: 2023,
        venue: "Curated Brief Summary",
        source: "curated",
      },
      {
        paper_id: "brief:road-3",
        number: 3,
        title: "Domain Shift Effects on Unpaved and Rural Surface Inspection",
        authors: ["Featured Brief Source C"],
        year: 2024,
        venue: "Curated Brief Summary",
        source: "curated",
      },
      {
        paper_id: "brief:road-4",
        number: 4,
        title: "Active Learning for Low-Resource Municipal Road Screening",
        authors: ["Featured Brief Source D"],
        year: 2025,
        venue: "Curated Brief Summary",
        source: "curated",
      },
    ],
    evidence_map: {
      nodes: [
        {
          id: "claim:c1",
          type: "claim",
          claim_id: "c1",
          label: "Smartphone detectors lower inspection cost on paved roads",
          confidence: "high",
          ref_numbers: [1, 2, 4],
        },
        {
          id: "claim:c2",
          type: "claim",
          claim_id: "c2",
          label: "Zero-shot transfer drops on unpaved rural roads",
          confidence: "moderate",
          ref_numbers: [1, 3],
        },
        {
          id: "claim:c3",
          type: "claim",
          claim_id: "c3",
          label: "Existing benchmarks cover night & wet weather well",
          confidence: "low",
          ref_numbers: [3, 4],
        },
        {
          id: "paper:brief:road-1",
          type: "paper",
          paper_id: "brief:road-1",
          label: "Multi-National Crowdsourced Road Benchmark",
          ref_number: 1,
          year: 2022,
          source: "curated",
        },
        {
          id: "paper:brief:road-2",
          type: "paper",
          paper_id: "brief:road-2",
          label: "Edge-Quantized Mobile Pavement Detection",
          ref_number: 2,
          year: 2023,
          source: "curated",
        },
        {
          id: "paper:brief:road-3",
          type: "paper",
          paper_id: "brief:road-3",
          label: "Domain Shift on Unpaved Rural Surfaces",
          ref_number: 3,
          year: 2024,
          source: "curated",
        },
        {
          id: "paper:brief:road-4",
          type: "paper",
          paper_id: "brief:road-4",
          label: "Active Learning for Municipal Screening",
          ref_number: 4,
          year: 2025,
          source: "curated",
        },
      ],
      edges: [
        { id: "e1", source: "claim:c1", target: "paper:brief:road-1", claim_id: "c1", paper_id: "brief:road-1", stance: "supports", ref_number: 1 },
        { id: "e2", source: "claim:c1", target: "paper:brief:road-2", claim_id: "c1", paper_id: "brief:road-2", stance: "supports", ref_number: 2 },
        { id: "e3", source: "claim:c1", target: "paper:brief:road-4", claim_id: "c1", paper_id: "brief:road-4", stance: "supports", ref_number: 4 },
        { id: "e4", source: "claim:c2", target: "paper:brief:road-3", claim_id: "c2", paper_id: "brief:road-3", stance: "supports", ref_number: 3 },
        { id: "e5", source: "claim:c2", target: "paper:brief:road-1", claim_id: "c2", paper_id: "brief:road-1", stance: "contextual", ref_number: 1 },
        { id: "e6", source: "claim:c3", target: "paper:brief:road-3", claim_id: "c3", paper_id: "brief:road-3", stance: "contradicts", ref_number: 3 },
        { id: "e7", source: "claim:c3", target: "paper:brief:road-4", claim_id: "c3", paper_id: "brief:road-4", stance: "contradicts", ref_number: 4 },
      ],
    },
  },
  {
    slug: "battery-storage-rural-microgrids",
    title: "Battery Storage for Rural Solar Microgrids",
    question:
      "What are the most effective battery storage technologies for rural microgrids?",
    category: "Clean Energy",
    yearSpan: "2021–2025",
    readMinutes: 4,
    executive_summary:
      "Lithium iron phosphate (LFP) batteries increasingly beat flooded lead-acid systems on levelized cost of storage over 7–10 year horizons due to cycle life, thermal resilience, and lower replacement logistics. Second-life EV packs and emerging sodium-ion cells show promise for cost-sensitive off-grid communities, though field degradation data in high-ambient-temperature climates remains uneven.",
    claims: [
      {
        claim_id: "c1",
        statement:
          "LFP delivers lower total lifecycle cost than lead-acid in high-cycling rural solar microgrids despite higher upfront capital cost.",
        confidence: "high",
        citations: [
          { paper_id: "brief:energy-1", stance: "supports", ref_number: 1 },
          { paper_id: "brief:energy-2", stance: "supports", ref_number: 2 },
        ],
      },
      {
        claim_id: "c2",
        statement:
          "High ambient heat without active cooling accelerates capacity fade in refurbished second-life battery packs.",
        confidence: "moderate",
        citations: [
          { paper_id: "brief:energy-3", stance: "supports", ref_number: 3 },
          { paper_id: "brief:energy-2", stance: "contextual", ref_number: 2 },
        ],
      },
    ],
    contradictions: [
      {
        topic: "Economic viability of second-life EV batteries",
        summary:
          "Simulation studies report steep capex savings, while remote deployment audits warn that inconsistent cell health and transport/testing costs can erase those savings.",
        paper_ids: ["brief:energy-2", "brief:energy-3"],
      },
    ],
    research_gaps: [
      "Multi-year field degradation curves for sodium-ion batteries operating above 35°C ambient temperatures.",
      "Standardized safe recycling and take-back supply chains for rural LFP installations.",
      "Hybrid storage sizing combining LFP with short-duration supercapacitors for agricultural milling loads.",
    ],
    methodology_comparisons: [
      {
        paper_id: "brief:energy-1",
        ref_number: 1,
        methodology: "Techno-economic LCOS simulation across off-grid load profiles",
        datasets: ["Rural village load logs"],
        limitations: ["Assumes stable replacement tariffs", "Excludes recycling fees"],
      },
      {
        paper_id: "brief:energy-2",
        ref_number: 2,
        methodology: "Comparative capex/opex lifecycle audit of LFP vs. lead-acid",
        datasets: ["Mini-grid operator records"],
        limitations: ["Varied maintenance practices across sites"],
      },
      {
        paper_id: "brief:energy-3",
        ref_number: 3,
        methodology: "Accelerated thermal cycling of second-life lithium modules",
        datasets: ["Lab aging curves"],
        limitations: ["Limited real-world humidity exposure"],
      },
    ],
    references: [
      { paper_id: "brief:energy-1", number: 1, title: "Levelized Cost of Storage in Off-Grid Solar Mini-Grids", authors: ["Featured Brief Source A"], year: 2022, venue: "Curated Brief Summary", source: "curated" },
      { paper_id: "brief:energy-2", number: 2, title: "LFP vs. Lead-Acid Maintenance Economics in Remote Sites", authors: ["Featured Brief Source B"], year: 2024, venue: "Curated Brief Summary", source: "curated" },
      { paper_id: "brief:energy-3", number: 3, title: "Thermal Degradation Risks in Second-Life Battery Arrays", authors: ["Featured Brief Source C"], year: 2025, venue: "Curated Brief Summary", source: "curated" },
    ],
    evidence_map: {
      nodes: [
        { id: "claim:c1", type: "claim", claim_id: "c1", label: "LFP beats lead-acid on lifecycle cost", confidence: "high", ref_numbers: [1, 2] },
        { id: "claim:c2", type: "claim", claim_id: "c2", label: "Ambient heat accelerates second-life fade", confidence: "moderate", ref_numbers: [2, 3] },
        { id: "paper:brief:energy-1", type: "paper", paper_id: "brief:energy-1", label: "LCOS in Off-Grid Solar Mini-Grids", ref_number: 1, year: 2022, source: "curated" },
        { id: "paper:brief:energy-2", type: "paper", paper_id: "brief:energy-2", label: "LFP vs. Lead-Acid Remote Economics", ref_number: 2, year: 2024, source: "curated" },
        { id: "paper:brief:energy-3", type: "paper", paper_id: "brief:energy-3", label: "Second-Life Thermal Degradation", ref_number: 3, year: 2025, source: "curated" },
      ],
      edges: [
        { id: "e1", source: "claim:c1", target: "paper:brief:energy-1", claim_id: "c1", paper_id: "brief:energy-1", stance: "supports", ref_number: 1 },
        { id: "e2", source: "claim:c1", target: "paper:brief:energy-2", claim_id: "c1", paper_id: "brief:energy-2", stance: "supports", ref_number: 2 },
        { id: "e3", source: "claim:c2", target: "paper:brief:energy-3", claim_id: "c2", paper_id: "brief:energy-3", stance: "supports", ref_number: 3 },
        { id: "e4", source: "claim:c2", target: "paper:brief:energy-2", claim_id: "c2", paper_id: "brief:energy-2", stance: "contextual", ref_number: 2 },
      ],
    },
  },
  {
    slug: "urban-tree-canopy-heat-islands",
    title: "Urban Tree Canopies & City Heat Islands",
    question:
      "How do urban tree canopies affect heat island temperatures in megacities?",
    category: "Climate",
    yearSpan: "2020–2025",
    readMinutes: 4,
    executive_summary:
      "Satellite land-surface temperature analyses consistently show measurable daytime cooling under mature urban tree canopies, especially when combined with permeable soils and reflective roofs. Nocturnal effects vary sharply by street canyon geometry and humidity: dense canopies can occasionally slow radiative heat release overnight.",
    claims: [
      {
        claim_id: "c1",
        statement:
          "Connected urban tree canopies significantly reduce peak afternoon surface temperatures relative to unshaded asphalt districts.",
        confidence: "high",
        citations: [
          { paper_id: "brief:cli-1", stance: "supports", ref_number: 1 },
          { paper_id: "brief:cli-2", stance: "supports", ref_number: 2 },
        ],
      },
      {
        claim_id: "c2",
        statement:
          "Overnight cooling benefits diminish in high-humidity, narrow street canyons where dense foliage traps warm air below roof height.",
        confidence: "moderate",
        citations: [
          { paper_id: "brief:cli-3", stance: "supports", ref_number: 3 },
        ],
      },
    ],
    contradictions: [
      {
        topic: "Nighttime urban heat mitigation",
        summary:
          "Regional park studies record modest overnight cooling, while high-density street canyon sensor networks report heat retention under closed crowns during calm humid nights.",
        paper_ids: ["brief:cli-1", "brief:cli-3"],
      },
    ],
    research_gaps: [
      "Under-representation of rapidly growing tropical and East African cities in longitudinal canopy studies.",
      "Trade-offs between irrigation water scarcity and drought-tolerant shade species selection.",
    ],
    methodology_comparisons: [
      {
        paper_id: "brief:cli-1",
        ref_number: 1,
        methodology: "Multi-season thermal satellite regression across canopy fractions",
        datasets: ["Urban thermal imagery"],
        limitations: ["Measures surface, not pedestrian air temp"],
      },
      {
        paper_id: "brief:cli-2",
        ref_number: 2,
        methodology: "Paired shaded vs. unshaded pedestrian sensor transects",
        datasets: ["Street-level microclimate loggers"],
        limitations: ["Short heatwave sampling window"],
      },
      {
        paper_id: "brief:cli-3",
        ref_number: 3,
        methodology: "Computational fluid dynamics of dense canyon airflow",
        datasets: ["3D city morphology models"],
        limitations: ["Idealized wind boundary assumptions"],
      },
    ],
    references: [
      { paper_id: "brief:cli-1", number: 1, title: "Satellite Analysis of Canopy Cover and Surface Cooling", authors: ["Featured Brief Source A"], year: 2021, venue: "Curated Brief Summary", source: "curated" },
      { paper_id: "brief:cli-2", number: 2, title: "Pedestrian-Level Shade Cooling During Extreme Heat", authors: ["Featured Brief Source B"], year: 2023, venue: "Curated Brief Summary", source: "curated" },
      { paper_id: "brief:cli-3", number: 3, title: "Airflow Trapping and Nocturnal Heat Under Dense Canopies", authors: ["Featured Brief Source C"], year: 2024, venue: "Curated Brief Summary", source: "curated" },
    ],
    evidence_map: {
      nodes: [
        { id: "claim:c1", type: "claim", claim_id: "c1", label: "Canopies reduce peak afternoon surface heat", confidence: "high", ref_numbers: [1, 2] },
        { id: "claim:c2", type: "claim", claim_id: "c2", label: "Dense canyons can trap warm air at night", confidence: "moderate", ref_numbers: [3] },
        { id: "paper:brief:cli-1", type: "paper", paper_id: "brief:cli-1", label: "Satellite Surface Cooling Analysis", ref_number: 1, year: 2021, source: "curated" },
        { id: "paper:brief:cli-2", type: "paper", paper_id: "brief:cli-2", label: "Pedestrian Shade Transect Study", ref_number: 2, year: 2023, source: "curated" },
        { id: "paper:brief:cli-3", type: "paper", paper_id: "brief:cli-3", label: "Nocturnal Street Canyon CFD Study", ref_number: 3, year: 2024, source: "curated" },
      ],
      edges: [
        { id: "e1", source: "claim:c1", target: "paper:brief:cli-1", claim_id: "c1", paper_id: "brief:cli-1", stance: "supports", ref_number: 1 },
        { id: "e2", source: "claim:c1", target: "paper:brief:cli-2", claim_id: "c1", paper_id: "brief:cli-2", stance: "supports", ref_number: 2 },
        { id: "e3", source: "claim:c2", target: "paper:brief:cli-3", claim_id: "c2", paper_id: "brief:cli-3", stance: "supports", ref_number: 3 },
      ],
    },
  },
  {
    slug: "llms-clinical-triage-safety",
    title: "LLMs in Clinical Triage & Patient Safety",
    question:
      "How reliable are large language models for emergency clinical triage decision support?",
    category: "Healthcare",
    yearSpan: "2023–2026",
    readMinutes: 5,
    executive_summary:
      "On structured vignette exams, frontier language models approximate experienced clinicians in recognizing urgent red flags, yet prospective hospital studies stress sensitivity to incomplete patient histories, multilingual phrasing, and over-confident triage recommendations when uncertainty should prompt escalation.",
    claims: [
      {
        claim_id: "c1",
        statement:
          "Modern LLMs perform strongly on curated vignette triage benchmarks when clinical symptoms are cleanly structured.",
        confidence: "high",
        citations: [
          { paper_id: "brief:med-1", stance: "supports", ref_number: 1 },
          { paper_id: "brief:med-2", stance: "supports", ref_number: 2 },
        ],
      },
      {
        claim_id: "c2",
        statement:
          "Calibration errors and missed edge-case symptoms rise when deployed on noisy, multilingual, or incomplete intake narratives.",
        confidence: "moderate",
        citations: [
          { paper_id: "brief:med-3", stance: "supports", ref_number: 3 },
        ],
      },
    ],
    contradictions: [
      {
        topic: "Readiness for autonomous patient-facing triage",
        summary:
          "Benchmark evaluations highlight parity with baseline triage scores, whereas real-world safety audits caution against autonomous routing without clinician-in-the-loop oversight.",
        paper_ids: ["brief:med-1", "brief:med-3"],
      },
    ],
    research_gaps: [
      "Prospective randomized safety evaluations in low-resource outpatient and community clinics.",
      "Benchmark coverage for non-English symptom descriptions and local endemic disease presentations.",
    ],
    methodology_comparisons: [
      { paper_id: "brief:med-1", ref_number: 1, methodology: "Structured clinical vignette scoring vs. physician consensus", datasets: ["Curated ED vignette sets"], limitations: ["No real patient interaction noise"] },
      { paper_id: "brief:med-2", ref_number: 2, methodology: "Human-AI collaborative triage simulation", datasets: ["De-identified intake notes"], limitations: ["Single hospital system"] },
      { paper_id: "brief:med-3", ref_number: 3, methodology: "Multilingual adversarial robustness audit", datasets: ["Translated symptom prompts"], limitations: ["Limited rare-disease cases"] },
    ],
    references: [
      { paper_id: "brief:med-1", number: 1, title: "Vignette-Based Triage Accuracy of Language Models", authors: ["Featured Brief Source A"], year: 2024, venue: "Curated Brief Summary", source: "curated" },
      { paper_id: "brief:med-2", number: 2, title: "Clinician-in-the-Loop Emergency Intake Assistance", authors: ["Featured Brief Source B"], year: 2025, venue: "Curated Brief Summary", source: "curated" },
      { paper_id: "brief:med-3", number: 3, title: "Calibration Failures in Multilingual Patient Triage", authors: ["Featured Brief Source C"], year: 2026, venue: "Curated Brief Summary", source: "curated" },
    ],
    evidence_map: {
      nodes: [
        { id: "claim:c1", type: "claim", claim_id: "c1", label: "Strong accuracy on structured clinical vignettes", confidence: "high", ref_numbers: [1, 2] },
        { id: "claim:c2", type: "claim", claim_id: "c2", label: "Calibration drops on noisy multilingual intake", confidence: "moderate", ref_numbers: [3] },
        { id: "paper:brief:med-1", type: "paper", paper_id: "brief:med-1", label: "Vignette Triage Accuracy Study", ref_number: 1, year: 2024, source: "curated" },
        { id: "paper:brief:med-2", type: "paper", paper_id: "brief:med-2", label: "Clinician-in-the-Loop Intake", ref_number: 2, year: 2025, source: "curated" },
        { id: "paper:brief:med-3", type: "paper", paper_id: "brief:med-3", label: "Multilingual Triage Safety Audit", ref_number: 3, year: 2026, source: "curated" },
      ],
      edges: [
        { id: "e1", source: "claim:c1", target: "paper:brief:med-1", claim_id: "c1", paper_id: "brief:med-1", stance: "supports", ref_number: 1 },
        { id: "e2", source: "claim:c1", target: "paper:brief:med-2", claim_id: "c1", paper_id: "brief:med-2", stance: "supports", ref_number: 2 },
        { id: "e3", source: "claim:c2", target: "paper:brief:med-3", claim_id: "c2", paper_id: "brief:med-3", stance: "supports", ref_number: 3 },
      ],
    },
  },
  {
    slug: "precision-agriculture-smallholders",
    title: "Satellite & AI Advisory for Smallholder Farms",
    question:
      "Can satellite imagery and mobile AI improve crop yield for smallholder farmers?",
    category: "Agriculture",
    yearSpan: "2020–2025",
    readMinutes: 4,
    executive_summary:
      "Fusing multispectral satellite indices with low-cost soil sensors improves early stress and pest detection across fragmented plots. Adoption depends heavily on localized voice/SMS delivery in regional languages and verifiable recommendations rather than raw dashboard accuracy.",
    claims: [
      {
        claim_id: "c1",
        statement:
          "Multispectral remote sensing detects drought and nitrogen stress days earlier than visual scouting alone.",
        confidence: "high",
        citations: [
          { paper_id: "brief:ag-1", stance: "supports", ref_number: 1 },
          { paper_id: "brief:ag-2", stance: "supports", ref_number: 2 },
        ],
      },
      {
        claim_id: "c2",
        statement:
          "Small plot sizes and persistent cloud cover reduce spatial reliability of purely optical satellite models.",
        confidence: "moderate",
        citations: [
          { paper_id: "brief:ag-2", stance: "contextual", ref_number: 2 },
          { paper_id: "brief:ag-3", stance: "supports", ref_number: 3 },
        ],
      },
    ],
    contradictions: [],
    research_gaps: [
      "Measured multi-season income impact after accounting for SMS advisory fatigue and input affordability.",
      "Open ground-truth crop boundary masks for intercropped highland farms.",
    ],
    methodology_comparisons: [
      { paper_id: "brief:ag-1", ref_number: 1, methodology: "SAR + optical fusion for cloud-resilient crop monitoring", datasets: ["Smallholder field polygons"], limitations: ["High preprocessing complexity"] },
      { paper_id: "brief:ag-2", ref_number: 2, methodology: "On-device leaf disease classifier paired with SMS alerts", datasets: ["Mobile leaf imagery"], limitations: ["Co-infection misclassifications"] },
      { paper_id: "brief:ag-3", ref_number: 3, methodology: "Farmer adoption survey of mobile advisory services", datasets: ["Longitudinal extension survey"], limitations: ["Self-reported yield estimates"] },
    ],
    references: [
      { paper_id: "brief:ag-1", number: 1, title: "Cloud-Resilient Remote Sensing for Fragmented Plots", authors: ["Featured Brief Source A"], year: 2022, venue: "Curated Brief Summary", source: "curated" },
      { paper_id: "brief:ag-2", number: 2, title: "Offline Mobile Crop Diagnostics with Localized Alerts", authors: ["Featured Brief Source B"], year: 2024, venue: "Curated Brief Summary", source: "curated" },
      { paper_id: "brief:ag-3", number: 3, title: "Adoption Drivers in Digital Agricultural Extension", authors: ["Featured Brief Source C"], year: 2025, venue: "Curated Brief Summary", source: "curated" },
    ],
    evidence_map: {
      nodes: [
        { id: "claim:c1", type: "claim", claim_id: "c1", label: "Early drought & stress detection via satellites", confidence: "high", ref_numbers: [1, 2] },
        { id: "claim:c2", type: "claim", claim_id: "c2", label: "Cloud cover degrades optical-only models", confidence: "moderate", ref_numbers: [2, 3] },
        { id: "paper:brief:ag-1", type: "paper", paper_id: "brief:ag-1", label: "Cloud-Resilient Plot Sensing", ref_number: 1, year: 2022, source: "curated" },
        { id: "paper:brief:ag-2", type: "paper", paper_id: "brief:ag-2", label: "Offline Mobile Crop Diagnostics", ref_number: 2, year: 2024, source: "curated" },
        { id: "paper:brief:ag-3", type: "paper", paper_id: "brief:ag-3", label: "Digital Extension Adoption Study", ref_number: 3, year: 2025, source: "curated" },
      ],
      edges: [
        { id: "e1", source: "claim:c1", target: "paper:brief:ag-1", claim_id: "c1", paper_id: "brief:ag-1", stance: "supports", ref_number: 1 },
        { id: "e2", source: "claim:c1", target: "paper:brief:ag-2", claim_id: "c1", paper_id: "brief:ag-2", stance: "supports", ref_number: 2 },
        { id: "e3", source: "claim:c2", target: "paper:brief:ag-3", claim_id: "c2", paper_id: "brief:ag-3", stance: "supports", ref_number: 3 },
      ],
    },
  },
  {
    slug: "ai-tutors-university-learning",
    title: "AI Tutors & Long-Term Retention in CS",
    question:
      "Do generative AI coding tutors improve long-term student learning outcomes in computer science?",
    category: "Education",
    yearSpan: "2023–2026",
    readMinutes: 4,
    executive_summary:
      "Socratic AI tutors that withhold full solutions and guide students with targeted hints improve homework completion and engagement. However, unrestricted answer generation can reduce unassisted exam performance when students bypass productive struggle.",
    claims: [
      {
        claim_id: "c1",
        statement:
          "Guardrailed Socratic tutoring prompts correlate with higher concept retention than unrestricted code-completion chatbots.",
        confidence: "moderate",
        citations: [
          { paper_id: "brief:edu-1", stance: "supports", ref_number: 1 },
          { paper_id: "brief:edu-2", stance: "supports", ref_number: 2 },
        ],
      },
      {
        claim_id: "c2",
        statement:
          "Unconstrained AI homework use can lower unassisted exam scores despite faster lab completion.",
        confidence: "moderate",
        citations: [
          { paper_id: "brief:edu-2", stance: "supports", ref_number: 2 },
        ],
      },
    ],
    contradictions: [
      {
        topic: "Overall effect of AI assistants on course grades",
        summary:
          "Immediate lab productivity rises sharply across nearly all cohorts, while delayed unassisted assessments show mixed or negative effects unless hint-only guardrails are enforced.",
        paper_ids: ["brief:edu-1", "brief:edu-2"],
      },
    ],
    research_gaps: [
      "Multi-semester tracking of debugging independence after introductory AI-assisted courses.",
      "Effective classroom evaluation norms in large cohorts with limited TA bandwidth.",
    ],
    methodology_comparisons: [
      { paper_id: "brief:edu-1", ref_number: 1, methodology: "Controlled lab trial with hint-only Socratic AI tutor", datasets: ["Intro CS student cohorts"], limitations: ["Single-semester duration"] },
      { paper_id: "brief:edu-2", ref_number: 2, methodology: "Delayed unassisted exam comparison across AI policies", datasets: ["University programming exams"], limitations: ["Self-selection bias in voluntary groups"] },
    ],
    references: [
      { paper_id: "brief:edu-1", number: 1, title: "Socratic Guardrails for Introductory CS AI Tutors", authors: ["Featured Brief Source A"], year: 2024, venue: "Curated Brief Summary", source: "curated" },
      { paper_id: "brief:edu-2", number: 2, title: "Short-Term Gains vs. Delayed Retention in AI-Assisted Coding", authors: ["Featured Brief Source B"], year: 2025, venue: "Curated Brief Summary", source: "curated" },
    ],
    evidence_map: {
      nodes: [
        { id: "claim:c1", type: "claim", claim_id: "c1", label: "Hint-only Socratic tutors boost concept retention", confidence: "moderate", ref_numbers: [1, 2] },
        { id: "claim:c2", type: "claim", claim_id: "c2", label: "Unrestricted chatbots can hurt unassisted exams", confidence: "moderate", ref_numbers: [2] },
        { id: "paper:brief:edu-1", type: "paper", paper_id: "brief:edu-1", label: "Socratic AI Tutor Lab Trial", ref_number: 1, year: 2024, source: "curated" },
        { id: "paper:brief:edu-2", type: "paper", paper_id: "brief:edu-2", label: "Delayed Retention CS Cohort Study", ref_number: 2, year: 2025, source: "curated" },
      ],
      edges: [
        { id: "e1", source: "claim:c1", target: "paper:brief:edu-1", claim_id: "c1", paper_id: "brief:edu-1", stance: "supports", ref_number: 1 },
        { id: "e2", source: "claim:c1", target: "paper:brief:edu-2", claim_id: "c1", paper_id: "brief:edu-2", stance: "supports", ref_number: 2 },
        { id: "e3", source: "claim:c2", target: "paper:brief:edu-2", claim_id: "c2", paper_id: "brief:edu-2", stance: "supports", ref_number: 2 },
      ],
    },
  },
];

export function getFeaturedBriefBySlug(slug: string): FeaturedBrief | undefined {
  return FEATURED_BRIEFS.find((brief) => brief.slug === slug);
}
