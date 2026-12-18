# Santa Chain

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

1. **Local Demo Mode (No AWS setup required):**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
2. **Connect to AWS (Cognito + API Gateway + DynamoDB + Amplify):**
   Copy `.env.example` to `frontend/.env.local` and populate the CloudFormation outputs from `aws/template.yaml`. See [docs/aws-deployment.md](docs/aws-deployment.md) for SAM deployment instructions, Amplify SPA rewrites, and estimated AWS costs.
3. **Run Tests & Build:**
   ```bash
   npm --prefix frontend test
   npm --prefix frontend run build
   ```
4. **Run Backend Tests (requires Python 3.12+ and pytest):**
   ```bash
   cd backend
   pip install -r requirements-dev.txt
   cd ..
   pytest tests/backend
   ```
