# SantaSync

An intelligent Secret Santa gift exchange platform built for the AWS Winter Hackathon.

## Tech Stack

- **Frontend:** React, Vite, TypeScript, Tailwind CSS, React Router, Lucide Icons, AWS Amplify
- **Backend:** Python, AWS Lambda, Amazon API Gateway
- **Auth & Data:** Amazon Cognito, Amazon DynamoDB
- **Hosting & IaC:** AWS Amplify (`aws/amplify.yml`), AWS SAM (`aws/template.yaml`)

## Repository Structure

```text
.
├── frontend/       # React + Vite + Tailwind CSS application
├── backend/        # Python AWS Lambda handlers and shared utilities
├── aws/            # AWS SAM infrastructure template and Amplify build spec
├── tests/          # Backend and integration test suites
├── sample-data/    # Sample exchange and participant JSON fixtures
└── docs/           # Architecture and design system documentation
```

## Design Theme

| Token | Hex | Usage |
| --- | --- | --- |
| Forest Green | `#12372A` | Primary brand surface, navigation, headings |
| Burgundy | `#722F37` | Secondary accent, festive highlights, badges |
| Cream | `#FFF8E7` | Page background, soft card surfaces |
| Gold | `#D4AF37` | Call-to-action highlights, borders, icons |

Typography uses **Inter** with **Lucide** icons and responsive layouts across mobile, tablet, and desktop breakpoints.

## Getting Started

1. Copy `.env.example` to `.env` (and `frontend/.env.local` if needed) and fill in AWS resource values.
2. Install frontend dependencies and verify the build:
   ```bash
   cd frontend
   npm install
   npm run build
   ```
3. Run backend tests (requires Python 3.12+ and pytest):
   ```bash
   cd backend
   pip install -r requirements-dev.txt
   cd ..
   pytest tests/backend
   ```
