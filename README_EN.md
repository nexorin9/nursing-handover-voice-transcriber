# Nursing Handover Voice-to-Structured Record and EMR Linkage System

## Project Background and Pain Points

Nurse handover is a core part of daily ward operations. Traditional handover relies on verbal narration or handwritten notes, which presents the following pain points:

- **Information Gaps**: Abnormal conditions mentioned during verbal handover are difficult to trace and verify in the EMR afterward
- **Risk Blind Spots**: Charge nurses struggle to quickly identify high-risk information gaps that are "mentioned verbally but have no EMR record"
- **Low Efficiency**: Handover content lacks structure, making subsequent statistics and analysis difficult
- **Difficult Verification**: Consistency checks between EMR records and verbal handover content rely on manual comparison

## 30-Second Demo Storyline

> Friday night shift: Nurse Li, on duty, speaks into the system: "Bed 3, Auntie Wang, temperature 38.5°C, just took ibuprofen orally, monitor until 10 PM. Bed 5, Uncle Liu, cough worsened, CT shows lung infection, respiratory department consultation requested. Bed 7, surgery cancelled today, patient is emotionally unstable, needs reassurance." The system automatically transcribes this into structured records, intelligently matches them to each patient's EMR档案, and automatically marks: "Auntie Wang - Temperature: mentioned verbally at 38.5°C, no EMR record", "Uncle Liu - Lung infection diagnosis: mentioned verbally, EMR admission diagnosis not updated", and other high-risk gaps, helping the charge nurse stay on top of ward dynamics.

## Core Features

- **Voice to Structured**: Automatically convert nurse handover voice/text into structured JSON records (bed-patient status-concerns-todos)
- **EMR Smart Linkage**: Automatically cross-verify verbal handover records with electronic medical record patient files
- **Risk Gap Detection**: Automatically flag high-risk information gaps that are "mentioned verbally but have no EMR record"
- **Multi-format Export**: Support HTML report, CSV list, and JSON format export

## Tech Stack

- **Language**: TypeScript
- **Runtime**: Node.js
- **Core Modules**: NLP slot extraction (regex + dictionary), EMR linkage matching, information gap detection engine

## Project Structure

```
nursing-handover-voice-transcriber/
├── src/
│   ├── bin/
│   │   └── cli.ts           # CLI entry point
│   ├── modules/            # Core business modules
│   ├── types/               # TypeScript type definitions
│   ├── utils/               # Utility functions
│   ├── config/              # Configuration management
│   └── data/                # EMR simulator
├── data/                    # Sample data
├── templates/               # HTML templates
├── tests/                   # Unit tests
└── README.md
```

## Installation and Running

```bash
# Install dependencies
npm install

# Compile TypeScript
npm run build

# Run CLI
npm run cli -- --input data/sample-handover.txt --output ./output

# Interactive mode
npm run cli -- --interactive
```

## CLI Parameter Description

| Parameter | Description |
|------|------|
| `--input, -i` | Input file path (text or audio) |
| `--output, -o` | Output directory path |
| `--format, -f` | Output format: json, html, csv |
| `--verbose, -v` | Show detailed logs |
| `--watch, -w` | Monitor directory for new files and process automatically |
| `--batch, -b` | Batch processing mode |
| `--interactive` | Interactive input mode |
| `--help` | Show help information |
| `--version` | Show version number |

## Output Format Description

### JSON Output Structure

```json
{
  "shiftDate": "2024-01-15",
  "shiftType": "night",
  "handoverEntries": [
    {
      "bedNumber": "3",
      "patientName": "Auntie Wang",
      "vitalSigns": { "temperature": 38.5 },
      "concernItems": ["Elevated temperature"],
      "diagnosis": "Suspected lung infection",
      "todoItems": ["Monitor until 10 PM"]
    }
  ],
  "gapItems": [
    {
      "bedNumber": "3",
      "patientName": "Auntie Wang",
      "gapType": "missing_diagnosis",
      "gapSeverity": "high",
      "description": "Temperature 38.5°C mentioned verbally, no EMR record"
    }
  ]
}
```

### HTML Report

Generates a visual handover report page, including:
- Bed overview cards
- Patient detail list
- High-risk gap list
- Searchable/filterable functionality

## Technical Implementation

1. **Speech to Text**: Mock mode (direct text input supported), can later integrate Whisper API
2. **NLP Slot Extraction**: Extract beds, patients, diagnoses, concerns, and todos based on regular expressions + medical dictionary
3. **EMR Linkage Matching**: Supports three matching modes: by bed number, by name, and fuzzy matching
4. **Gap Detection**: Detects risk items such as missing diagnoses, unmentioned abnormal lab results, and medication discrepancies

## Use Cases

- Charge nurse daily rounds: Quickly grasp ward dynamics and risk points
- Nursing department quality control: Verify consistency between handover records and EMR
- Shift handover: Structured handover records facilitate traceability
- Teaching demonstration: Simulated handover scenario training

## License

MIT

---

## Support the Author

If you find this project helpful, feel free to buy me a coffee! ☕

![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| Chain | Address |
|-------|---------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
