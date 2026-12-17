# SantaSync Architecture Overview

## Stack Summary

- **Frontend Hosting:** AWS Amplify hosting a React + Vite SPA (`frontend/`).
- **Authentication:** Amazon Cognito User Pool integrated via AWS Amplify.
- **API Layer:** Amazon API Gateway forwarding authenticated requests to Python AWS Lambda functions (`backend/`).
- **Persistence:** Amazon DynamoDB single-table design (`SantaSyncTable`) for exchanges, participants, wishlists, and assignments.

## Initial Repository Scope

This repository is initialized with the foundational scaffolding:
- Routing and reusable responsive layouts in `frontend/`
- Health-check Lambda handler and configuration helpers in `backend/`
- Starter SAM template and Amplify build configuration in `aws/`
- Sample JSON fixtures in `sample-data/` and unit test stubs in `tests/`
