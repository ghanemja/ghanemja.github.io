/**
 * Janelle's record: every publication and patent, in the order the book
 * turns through them (by when the work was done). The book's left-hand page
 * and the card beside it are set from these words; the right-hand page is
 * the figure as published, and the model is what stands up off it.
 *
 * Sources, checked November 2026:
 * - papers: OpenAlex author A5057347997 / ORCID 0000-0001-7023-1945 and the
 *   records and PDFs on DSpace@MIT (hdl 1721.1/165229, 178141, 178902);
 *   the IJRC article at doi 10.1155/2022/8827417.
 * - patents: Google Patents and the USPTO grant PDFs for US 12,743,068 B1
 *   and US 12,646,010 B2 (inventor search "Janelle Ghanem": two results).
 * - bio: Miami University Alumni Association "18 of the Last 9" announcement
 *   (Jan 2025) and the Major Insight podcast (Apr 2021).
 *
 * `sheet` is the figure printed on the right-hand page; `model` names the
 * pop-up in models.js; `place` says where on the figure the model stands
 * (figure fractions) when it is laid out on the drawing itself.
 */

export const ME = 'Janelle Ghanem'

export const PERSON = {
  name: 'Janelle Ghanem',
  role: 'Associate Technical Staff, MIT Lincoln Laboratory',
  line: 'I lead physics-based AI at MIT Lincoln Laboratory, and I build playful software on the side.',
  email: 'janghanem@gmail.com',
  orcid: 'https://orcid.org/0000-0001-7023-1945',
  github: 'https://github.com/ghanemja',
  huggingface: 'https://huggingface.co/jang0294',
}

const AIA = 'Sponsored by the Department of the Air Force–MIT Artificial Intelligence Accelerator (Cooperative Agreement FA8750-19-2-1000).'

export const ENTRIES = [
  {
    id: 'ijrc',
    kind: 'paper',
    kindLabel: 'Journal article',
    year: 2022,
    date: '2022-05-06',
    title: 'A Methodology for an FPGA Implementation of a Programmable Logic Controller to Control an Atomic Layer Deposition System',
    short: 'Ladder logic on an FPGA',
    authors: ['Peter Andrew Jamieson', 'Donald Blank', 'Janelle Ghanem', 'Tyler McGrew', 'Giancarlo Corti'],
    venue: 'International Journal of Reconfigurable Computing',
    venueDetail: 'International Journal of Reconfigurable Computing, vol. 2022, Article ID 8827417, 10 pages',
    url: 'https://doi.org/10.1155/2022/8827417',
    doi: '10.1155/2022/8827417',
    links: [
      { label: 'Read the paper', href: 'https://doi.org/10.1155/2022/8827417' },
      { label: 'PDF', href: 'https://downloads.hindawi.com/journals/ijrc/2022/8827417.pdf' },
    ],
    note: 'Open access (CC BY). From my undergraduate work at Miami University.',
    problem: 'Industrial machines run on programmable logic controllers programmed in ladder diagrams: expensive hardware, millisecond timing, and a limited number of I/O pins.',
    contribution: 'We took the ladder-diagram control of a real cold-walled atomic layer deposition (ALD) system, converted it to Verilog HDL with our own software flow, and ran the machine from an FPGA prototyping board we designed. The FPGA matched the PLC.',
    numbers: [
      ['Timing', 'milliseconds → nanoseconds'],
      ['I/O', 'more pins than a microcontroller'],
      ['Cost and power', 'lower than a PLC'],
    ],
    sheet: 'book/figures/ijrc-ladder.png',
    fig: 'The method',
    sheetNote: 'DRAWN FOR THIS SITE',
    shows: 'A ladder rung, the Verilog it becomes and the FPGA board that ran the reactor. This drawing was made for this site from the paper’s method; the paper’s own figures are at the DOI.',
    model: 'ald',
    callouts: [
      ['rung', 'The rung conducts and VALVE_A energises'],
      ['conv', 'Ladder symbols in, Verilog out'],
      ['board', 'FPGA running the converted ladder logic'],
      ['film', 'Film grows one atomic layer per cycle'],
    ],
    modelNote: 'The method as a working bench, in 3D: current runs the copper ladder and VALVE_A’s coil energises; the ladder symbols go into a converter and the Verilog types itself out on a screen; the code goes onto an FPGA prototyping board as a bitstream; and the board drives a cut-open reactor, valves A and B taking turns while the film on the wafer grows one atomic layer per cycle.',
    abstract:
      'An industrial cold-walled ALD system controlled by either a traditional PLC or an FPGA prototyping board. Ladder-diagram control for the PLC is converted to Verilog HDL and programmed onto an FPGA that runs the real machine, with finer timing control, more I/O and lower power than the PLC.',
    bibtex: `@article{jamieson2022fpga,
  title   = {A Methodology for an {FPGA} Implementation of a Programmable Logic Controller to Control an Atomic Layer Deposition System},
  author  = {Jamieson, Peter Andrew and Blank, Donald and Ghanem, Janelle and McGrew, Tyler and Corti, Giancarlo},
  journal = {International Journal of Reconfigurable Computing},
  volume  = {2022},
  pages   = {8827417},
  year    = {2022},
  doi     = {10.1155/2022/8827417}
}`,
  },
  {
    id: 'us12743068',
    kind: 'patent',
    kindLabel: 'Issued patent',
    year: 2026,
    date: '2026-09-22',
    number: 'US 12,743,068 B1',
    title: 'Artificial intelligence powered, semantic preserving conversion system for hardware dedicated languages and programmable hardware',
    short: 'AI that rewrites controller code',
    authors: ['Janelle Ghanem'],
    inventorsNote: 'Sole inventor',
    assignee: 'Process Champ, LLC',
    filed: '2023-08-08',
    priority: '2022-08-08',
    application: 'US 18/231,287',
    url: 'https://patents.google.com/patent/US12743068B1/en',
    links: [
      { label: 'Read the patent', href: 'https://patents.google.com/patent/US12743068B1/en' },
      { label: 'USPTO PDF', href: 'https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/12743068' },
    ],
    problem: 'Factory equipment is programmed in hardware-dedicated languages, a different one for each controller vendor, so the controllers become legacy hardware that only a few specialists can maintain.',
    contribution: 'Code is uploaded or built from blocks on any device. An AI model trained for the job parses it, keeps its meaning, and converts it to a hardware description language. The result is tested in simulation, checked, and sent to the controller that runs the robot.',
    numbers: [
      ['Inventor', 'Janelle Ghanem (sole)'],
      ['Filed', 'Aug 8, 2023 (provisional Aug 8, 2022)'],
      ['Assignee', 'Process Champ, LLC'],
    ],
    sheet: 'book/figures/us12743068-fig1.png',
    fig: 'FIG. 1',
    sheetNo: 'Sheet 1 of 10',
    shows: 'The system: a personal electronic device (12), the network (16), the conversion servers (14), the controller (18) and the industrial robot it drives (20).',
    model: 'conv',
    callouts: [
      ['device', 'Code written as ladder logic'],
      ['server', 'AI converts it to HDL, meaning intact'],
      ['controller', 'Controller runs the converted code'],
      ['robot', 'The industrial robot it drives'],
    ],
    modelNote: 'FIG. 1 as a working cell, each part on the line that drew it: a laptop (device 12) with ladder logic on the left of its screen and Verilog on the right; the network (16) as a glass cloud; a rack of conversion servers (14) whose AI model lights as code passes through; the controller (18), a PLC on a DIN rail in an open cabinet; and a six-axis industrial robot (20) moving a part between two fixtures. Code cards leave the device as ladder logic and come out of the servers as Verilog.',
    abstract:
      'Systems and methods for providing semantic preserving conversion of code into hardware dedicated languages. A prompt is generated at a personal electronic device for building or providing code for conversion. The received code is processed through an artificial intelligence powered model which analyzes semantics of the provided code and converts it into at least one HDL. The converted code is transmitted to the controller for execution at the industrial equipment.',
  },
  {
    id: 'us12646010',
    kind: 'patent',
    kindLabel: 'Issued patent',
    year: 2026,
    date: '2026-06-02',
    number: 'US 12,646,010 B2',
    title: 'Systems and methods for leveraging a knowledge graph',
    short: 'Predicting the next edge in a knowledge graph',
    authors: ['Sadra Amiri Moghadam', 'Reza Momenifar', 'Gupta Gundlapalli', 'Janelle Ghanem', 'Wanying Ding', 'Anagha Rumade', 'Javier Ortiz'],
    assignee: 'JPMorgan Chase Bank, N.A.',
    filed: '2022-12-08',
    application: 'US 18/063,671',
    url: 'https://patents.google.com/patent/US12646010B2/en',
    links: [
      { label: 'Read the patent', href: 'https://patents.google.com/patent/US12646010B2/en' },
      { label: 'USPTO PDF', href: 'https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/12646010' },
    ],
    problem: 'Pairing venture capital firms with the start-ups they should back depends on who knows whom. The relationships are a graph, but a graph is hard to ask forward-looking questions of.',
    contribution: 'The graph is embedded so every node and edge becomes a vector. Peer groups come from where nodes fall in that space, edges are predicted from the distance between head and tail, and a gradient-boosted model predicts each firm’s next action. The insights go into a database people can query.',
    numbers: [
      ['Filed', 'Dec 8, 2022'],
      ['Assignee', 'JPMorgan Chase Bank, N.A.'],
      ['Inventors', 'seven, with Janelle Ghanem'],
    ],
    sheet: 'book/figures/us12646010-fig1.png',
    fig: 'FIGURE 1',
    sheetNo: 'Sheet 1 of 4',
    shows: 'Graph 100: venture capital nodes (shaded) with edges (184) to target companies, and a peer group (160) found in the embedding.',
    model: 'graph',
    callouts: [
      ['firm', 'Venture firm (VC node)'],
      ['startup', 'A start-up it backs (target node)'],
      ['peers', 'Peer group: neighbours in the embedding'],
      ['predicted', 'Predicted next investment'],
    ],
    modelNote: 'The claimed method, illustrated on the patent’s own graph: venture firms as pop-up bank fronts, start-ups as little shopfronts, drawn in pen and wash, with coins flowing along each investment. They lift into an embedding, Peer Group 160 clusters together, VC 124 lands beside start-up 144 so a new investment is predicted, and the graph settles back with it drawn in.',
    abstract:
      'Embedding a graph so that each node and edge has a vector; generating peer node groups and edge predictions from those vectors; training a machine learning model on them to predict a future action; and storing the resulting insights in an insight database with an interface to it.',
  },
  {
    id: 'sif',
    kind: 'paper',
    kindLabel: 'Technical report',
    year: 2026,
    date: '2026-03-20',
    title: 'Neural Networks for Stress Intensity Factor Vertex Prediction',
    short: 'A surrogate for crack growth in aircraft',
    authors: ['Ian Hokaj', 'Janelle Ghanem'],
    venue: 'MIT Lincoln Laboratory · DSpace@MIT',
    venueDetail: 'Technical report, MIT Lincoln Laboratory, DSpace@MIT, hdl:1721.1/165229',
    url: 'https://hdl.handle.net/1721.1/165229',
    links: [
      { label: 'Read the paper', href: 'https://hdl.handle.net/1721.1/165229' },
      { label: 'PDF', href: 'https://dspace.mit.edu/bitstream/1721.1/165229/1/Hokaj_AIA_Paper.pdf' },
    ],
    note: AIA,
    problem: 'The Air Force predicts fatigue life in ageing aircraft with AFGROW, which interpolates between precomputed stress intensity factors. The interpolation error forces conservative maintenance schedules.',
    contribution: 'A neural-network surrogate in place of AFGROW’s interpolation for the corner-cracked hole, trained on a large finite-element dataset cleaned with an iterative RANSAC outlier filter and tested with splits that match how it would be used.',
    numbers: [
      ['Error (MAPE)', '2.77% → 1.60%, over 40% lower'],
      ['Fit', 'R² above 0.99'],
      ['Caveat', 'dense grids favour interpolation'],
    ],
    sheet: 'book/figures/sif-fig2.png',
    fig: 'Fig. 2',
    shows: 'A corner-cracked hole in a finite-width plate: thickness t, hole radius R, width 2W, and a quarter-elliptical crack of depth a and length c, measured round the front by ϕ.',
    model: 'crack',
    callouts: [
      ['crack', 'Corner crack, growing with each load cycle'],
      ['vertex', 'Vertex A: K predicted here'],
      ['net', 'Neural surrogate replaces interpolation'],
      ['data', 'Finite-element dataset, cleaned by RANSAC'],
    ],
    modelNote: 'A cracked plate in a test rig, in 3D: load cycles grow the corner crack, the stress field glowing round its front; an iterative RANSAC filter knocks the outliers off the finite-element dataset; and the network takes the four geometry ratios in and gives the stress intensity at vertices A and C.',
    abstract:
      'Fatigue life prediction tools like AFGROW interpolate between expensive stress intensity factor solutions. A neural network surrogate for the finite-width corner-cracked hole outperforms that interpolation in low-data regimes, cutting MAPE from 2.77% to 1.60% with R² above 0.99, while denser synthetic grids favour traditional interpolation, so adoption should follow an analysis of data density.',
    bibtex: `@techreport{hokaj2026sif,
  title       = {Neural Networks for Stress Intensity Factor Vertex Prediction},
  author      = {Hokaj, Ian and Ghanem, Janelle},
  institution = {MIT Lincoln Laboratory},
  year        = {2026},
  month       = mar,
  type        = {Technical Report},
  url         = {https://hdl.handle.net/1721.1/165229}
}`,
  },
  {
    id: 'cadme',
    kind: 'paper',
    kindLabel: 'Technical report',
    year: 2026,
    date: '2026-10-26',
    title: 'CADME-1k: A Multimodal Dataset for CAD Understanding',
    short: 'Teaching AI how a part was built',
    authors: ['Spencer Goldstein', 'Janelle Ghanem'],
    venue: 'MIT Lincoln Laboratory · DSpace@MIT',
    venueDetail: 'Technical report, MIT Lincoln Laboratory, DSpace@MIT, hdl:1721.1/178141',
    url: 'https://dspace.mit.edu/handle/1721.1/178141',
    links: [{ label: 'Read the paper', href: 'https://dspace.mit.edu/handle/1721.1/178141' }],
    note: AIA,
    problem: 'CAD datasets keep either the shape or one slice of how it was made. None keeps sketches, constraints, parameters, feature trees and assemblies together, so AI can recognise a part but not understand how it was built or how to change it.',
    contribution: '1,000 engineering assemblies, each in 12 modalities across visual, geometric, symbolic and textual understanding, with a validated collection pipeline and a first baseline: constraint extraction by fine-tuning a vision-language model.',
    numbers: [
      ['Assemblies', '1,000, in 12 modalities'],
      ['Prior datasets', '14 compared; none covers more than 4'],
      ['Baseline', 'constraint-kind F1 11% → 28% fine-tuned'],
    ],
    sheet: 'book/figures/cadme-fig2.png',
    fig: 'Fig. 2',
    shows: 'The three-view engineering blueprint for MotorBase_NEMA23 (rev. A): top, front and right projections, with the dimensions removed so a model has to infer them.',
    model: 'cad',
    callouts: [
      ['part', 'One assembly: MotorBase_NEMA23'],
      ['mods', 'Its 12 modalities, in four groups'],
    ],
    modelNote: 'One assembly, twelve modalities. MotorBase_NEMA23 is sketched, extruded and drilled on its own drawing, and its NEMA 23 stepper mates. Then the dataset’s 12 modalities light one by one, as cards in Table I’s four groups (geometry and documentation, design process, assembly, semantic), and the part shows each: its triangle mesh, the drawing’s views standing up, the script that rebuilds it, the feature tree, parameters and unitless parameters, the constraint graph, the mate graph, the bill of materials, the exploded view, the part segmented by colour, and a description in words.',
    abstract:
      'CADME-1k represents the CAD creation process visually, geometrically, symbolically and textually: 1,000 engineering assemblies across 12 modalities, so AI systems can move from recognising what an object looks like toward understanding how it is constructed and how it can be modified. The paper details one supported task, constraint extraction.',
    bibtex: `@techreport{goldstein2026cadme,
  title       = {{CADME-1k}: A Multimodal Dataset for {CAD} Understanding},
  author      = {Goldstein, Spencer and Ghanem, Janelle},
  institution = {MIT Lincoln Laboratory},
  year        = {2026},
  month       = oct,
  type        = {Technical Report},
  url         = {https://dspace.mit.edu/handle/1721.1/178141}
}`,
  },
  {
    id: 'trace',
    kind: 'paper',
    kindLabel: 'Technical report',
    year: 2026,
    date: '2026-11-20',
    title: 'Traceability Review and Acquisition Compliance Engine',
    short: 'Every requirement checked, every finding cited',
    authors: ['Austin Gurule', 'Janelle Ghanem', 'Benjamin McCloskey'],
    venue: 'MIT Lincoln Laboratory · DSpace@MIT',
    venueDetail: 'Technical report, MIT Lincoln Laboratory, DSpace@MIT, hdl:1721.1/178902',
    url: 'https://dspace.mit.edu/handle/1721.1/178902',
    links: [{ label: 'Read the paper', href: 'https://dspace.mit.edu/handle/1721.1/178902' }],
    note: AIA,
    problem: 'Program offices check contractor deliverables against hundreds of requirements by hand. The costliest failure is the requirement nobody checked, and most AI tools for acquisition serve the contractor, not the Government.',
    contribution: 'TRACE treats the Government’s documents as ground truth, enumerates every requirement, judges each deliverable against each one with a quotation and its exact character location, and separately flags work outside the contract. A person makes every final call.',
    numbers: [
      ['Citations', '256 of 256 verified against the source'],
      ['Replay', 'byte for byte, from a content-addressed cache'],
      ['Agreement', '65.3% with the answer key; every miss traced to policy'],
    ],
    sheet: 'book/figures/trace-fig1.png',
    fig: 'Fig. 1',
    shows: 'The TRACE architecture: Government documents build the requirement baseline, contractor documents become citation-ready passages, and retrieval feeds a forward and a reverse pass into a cited matrix for a human reviewer.',
    model: 'trace',
    callouts: [
      ['gov', 'Government documents: ground truth'],
      ['con', 'Contractor deliverables under review'],
      ['hub', 'Retrieval: keywords and embeddings'],
      ['matrix', '72 verdicts, each cited to the source'],
      ['stamp', 'A person makes the call'],
    ],
    modelNote: 'Fig. 1 as pop-ups in five steps: a government building and a contractor’s office send their pages to two parser machines, which turn them into requirements and passages; retrieval by keywords and embeddings pairs them under a two-ring gyroscope; a pair of scales checks each pairing forward and back; and on the reviewer’s clipboard the matrix’s 72 bars rise to Table IV’s verdicts before a person stamps it.',
    abstract:
      'A decision support tool that treats Government documents as ground truth, enumerates every requirement, evaluates each contractor submission against each requirement with a quotation and exact character location for every finding, and flags content outside the contractual scope. On a synthetic program, all 256 citations were verified, runs replayed byte for byte, and no deficiency was reported as satisfied.',
    bibtex: `@techreport{gurule2026trace,
  title       = {Traceability Review and Acquisition Compliance Engine},
  author      = {Gurule, Austin and Ghanem, Janelle and McCloskey, Benjamin},
  institution = {MIT Lincoln Laboratory},
  year        = {2026},
  month       = nov,
  type        = {Technical Report},
  url         = {https://dspace.mit.edu/handle/1721.1/178902}
}`,
  },
]

/* patents get BibTeX too, so the whole record can be cited from one file */
for (const e of ENTRIES) {
  if (e.kind !== 'patent' || e.bibtex) continue
  const key = `ghanem${e.year}${e.number.replace(/\D/g, '').slice(2, 8)}`
  e.bibtex = `@misc{${key},
  title     = {${e.title}},
  author    = {${e.authors.join(' and ')}},
  note      = {U.S. Patent ${e.number.replace(/^US /, '')}, issued ${e.date}; assignee ${e.assignee}},
  year      = {${e.year}},
  url       = {${e.url}}
}`
}

export const PAPERS = ENTRIES.filter((e) => e.kind === 'paper')
export const PATENTS = ENTRIES.filter((e) => e.kind === 'patent')

export const fmtDate = (iso, month = 'short') =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month, day: 'numeric', year: 'numeric', timeZone: 'UTC' })

export const EDUCATION = [
  {
    where: 'Miami University, Oxford, Ohio',
    what: 'Bachelor’s degree in Computer Science, minor in Mechanical Engineering; MiniMBA',
    when: '2021',
    detail: 'Varsity women’s tennis (NCAA Division I) alongside DARPA-funded machine learning research, and a senior design project converting PLC ladder logic for FPGAs, the line of work behind the 2022 journal article.',
  },
]

export const EXPERIENCE = [
  {
    where: 'MIT Lincoln Laboratory',
    what: 'Associate Technical Staff',
    when: 'now',
    detail: 'Leads physics-based AI; principal investigator of a computer vision program; sensor command and control and NASA deployments; mentor in the Department of the Air Force–MIT AI Accelerator, where the three 2026 reports were written with Air Force researchers.',
  },
  {
    where: 'JPMorgan Chase & Co.',
    what: 'Software engineer',
    when: 'from 2021',
    detail: 'Helped pioneer the firm’s Data Marketplace, featured in Forbes; co-inventor on the knowledge-graph patent; Columbus tech hub ambassador. Interned there in 2020.',
  },
]

export const HONORS = [
  { what: 'Miami University Alumni Association “18 of the Last 9” Award', when: '2025', detail: 'Eighteen alumni from the last nine graduating classes recognised as leaders, innovators and changemakers.' },
  { what: 'ITA All-Academic Scholar-Athlete', when: 'Miami University', detail: 'Intercollegiate Tennis Association.' },
  { what: 'Mid-American Conference Honor Roll', when: 'Miami University', detail: '' },
]
