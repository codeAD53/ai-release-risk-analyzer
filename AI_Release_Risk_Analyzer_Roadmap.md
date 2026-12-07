**PROJECT DEVELOPMENT ROADMAP**

**AI Release Risk & Impact Analyzer**

Complete development plan from problem identification to deployment

This roadmap presents the project as a developer would build it from scratch, starting with problem identification and ending with deployment. It is organised into development phases, milestones, tasks, objectives and completion criteria, and it distinguishes the work already completed from the work that remains.

| **Item**             | **Detail**                                                               |
|----------------------|--------------------------------------------------------------------------|
| Document type        | Master development plan                                                  |
| Current focus        | Phase 4 – Frontend Dashboard and API Integration                         |
| Last completed phase | Phase 3 – Core Analysis Engine                                           |
| Primary stack        | React, TypeScript, Node.js, Express, Git CLI, Gemini, Ollama, PostgreSQL |

# 1. Project Overview

**Project name:** AI Release Risk & Impact Analyzer

### Project objective

To develop a tool that analyzes changes between two Git commits, identifies potentially affected components and tests, evaluates release risk, and generates evidence-based explanations to help developers make informed release decisions.

### Core problem it solves

When developers modify code, those changes may indirectly affect other components through dependencies. Identifying these effects manually can be time-consuming and error-prone. The system automates this analysis and provides an understandable release risk assessment.

### Planned technology stack

| **Layer**                          | **Technology**                        |
|------------------------------------|---------------------------------------|
| Frontend                           | React, TypeScript                     |
| Backend                            | Node.js, Express, TypeScript          |
| Version control analysis           | Git CLI                               |
| Dependency analysis                | TypeScript/JavaScript import analysis |
| AI cloud provider                  | Google Gemini                         |
| Local AI provider                  | Ollama                                |
| Local AI model                     | Qwen 2.5 3B                           |
| Database (planned)                 | PostgreSQL                            |
| Vector database (future extension) | pgvector                              |
| Programming languages              | TypeScript, JavaScript                |
| Testing                            | Automated unit and integration tests  |
| Version control                    | Git and GitHub                        |

# 2. Development Lifecycle

The project is divided into eight phases. Phase 3 is complete; the Phase 4 frontend is implemented and locally verified end to end.

| **Phase** | **Title**                                 | **Description**                                                                        | **Status**             |
|-----------|-------------------------------------------|----------------------------------------------------------------------------------------|------------------------|
| 1         | Project Planning and Requirement Analysis | Identify the problem, objectives, users, requirements and project scope.               | Foundation established |
| 2         | Architecture and Environment Setup        | Design the architecture, repository structure, development environment and interfaces. | Core setup completed   |
| 3         | Core Analysis Engine                      | Git diff, dependency analysis, risk scoring, evidence generation and AI explanations.  | Completed              |
| 4         | Frontend Dashboard and API Integration    | Connect the analysis engine to a user-friendly React dashboard.                        | Implemented; local E2E verified |
| 5         | Database and Persistent Storage           | Store projects, analysis history, results and user-related information.                | Planned                |
| 6         | Advanced Analysis and Intelligence        | Improve dependency understanding, historical analysis and AI-based insights.           | Planned                |
| 7         | Testing, Security and Optimization        | Validate correctness, reliability, security and performance.                           | Planned                |
| 8         | Deployment and Documentation              | Prepare the application for real users, deployment and demonstration.                  | Planned                |

# 3. Phase 1 – Project Planning and Requirement Analysis

**Objective:** Understand the problem and define what the system should accomplish before writing code.

## 1.1 Problem identification

Challenges developers face when releasing software:

- A code change can affect multiple dependent files.
- Developers may not know which tests should be executed.
- Manual impact analysis can be time-consuming.
- Release decisions are sometimes made without sufficient evidence.
- Existing analysis tools may not explain the practical implications of changes.

## 1.2 Project objectives

1. Compare two Git commits.
2. Identify modified, added, deleted and renamed files.
3. Identify directly and indirectly affected components.
4. Identify potentially affected tests.
5. Detect newly unresolved imports.
6. Calculate release risk using explainable rules.
7. Generate evidence-based explanations using AI.
8. Present the analysis through a dashboard.

## 1.3 Functional requirements

| **ID** | **Requirement**                                   |
|--------|---------------------------------------------------|
| FR-01  | Accept a Git repository and two commit references |
| FR-02  | Extract changes between commits                   |
| FR-03  | Analyze file dependencies                         |
| FR-04  | Identify potentially affected components          |
| FR-05  | Identify related tests                            |
| FR-06  | Detect unresolved imports                         |
| FR-07  | Calculate release risk                            |
| FR-08  | Generate evidence-based explanations              |
| FR-09  | Display analysis results                          |
| FR-10  | Maintain analysis history (planned)               |

## 1.4 Non-functional requirements

These describe how the system should operate:

- Reliability
- Maintainability
- Performance
- Scalability
- Security
- Accuracy
- Usability
- Extensibility

## 1.5 Project scope

Decide what the first version will and will not support. For example:

- Initial focus: JavaScript and TypeScript repositories.
- Git commit comparison rather than unrestricted repository monitoring.
- Evidence-based analysis rather than claiming to predict every possible failure.
- AI explanations rather than AI-controlled risk calculations.

> **Deliverable**
>
> Project requirements and scope document.

# 4. Phase 2 – System Architecture and Environment Setup

**Objective:** Design the application structure and prepare the development environment.

## 2.1 System architecture

Separate the project into independent layers:

| **Layer**       | **Responsibility**                           |
|-----------------|----------------------------------------------|
| Frontend        | User interface and visualizations            |
| API             | Receives requests and coordinates operations |
| Analysis engine | Git, dependency, test and risk analysis      |
| AI layer        | Explanation generation                       |
| Database        | Persistent data storage                      |

## 2.2 Technology stack selection

- React and TypeScript for the dashboard.
- Node.js and Express for the backend.
- Git CLI for commit comparison.
- Gemini and Ollama for AI explanation generation.
- PostgreSQL for persistent storage.

## 2.3 Repository initialization

Create the project repository and configure:

- Git and GitHub.
- Node.js and npm.
- TypeScript.
- Workspace/package configuration.
- Environment variables.
- Development scripts.
- .gitignore.

## 2.4 Modular architecture

Separate the code into logical packages. The project uses the following structure:

```text
ai-release-risk-analyzer/
│
├── apps/
│   ├── api/
│   └── web/                 # Frontend planned
│
├── packages/
│   └── analysis/
│
├── package.json
├── tsconfig.json
├── .env.example
└── README.md
```

## 2.5 API contracts

Decide how different modules communicate. For example:

```text
GET /api/v1/analyze?base=COMMIT_A&target=COMMIT_B
```

The API should return a consistent, structured analysis result.

> **Deliverable**
>
> Working development environment, repository structure and initial system architecture.

# 5. Phase 3 – Core Analysis Engine

**Status: Completed**

**Objective:** Build the main functionality that analyzes software changes and determines release risk. This phase contains the most important technical logic of the project.

## Milestone 3.1 – Git Diff Analysis

**Objective:** Identify changes between two Git commits.

**Tasks:**

1. Accept base and target commit references.
2. Validate commit identifiers.
3. Execute Git diff commands.
4. Identify changed files.
5. Identify change types.
6. Handle renames and deletions.
7. Produce structured change information.

**Key Git command:**

```text
git diff --name-status -M -z BASE TARGET
```

**Output:** A structured list of changed files and their statuses.

## Milestone 3.2 – Dependency Impact Analysis

**Objective:** Identify which other files may be affected by a change.

### Milestone 3.2A – Dependency Detection

1. Parse JavaScript and TypeScript imports.
2. Detect different import patterns.
3. Resolve relative import paths.
4. Identify unresolved imports.
5. Distinguish resolved from unresolved dependencies.
6. Handle deleted and renamed files.
7. Identify direct dependencies.

### Milestone 3.2B – Transitive Dependency Analysis

1. Build a dependency graph.
2. Identify files that depend on changed files.
3. Trace indirect dependencies.
4. Handle circular dependencies.
5. Identify dependency paths.
6. Avoid duplicate affected-file results.

**Output:**

- Direct dependencies.
- Indirectly affected files.
- Dependency paths.
- Unresolved imports.

## Milestone 3.3 – Test Impact Analysis

**Objective:** Identify tests that may be relevant to changed components.

1. Identify test files.
2. Analyze test-file dependencies.
3. Match tests to affected components.
4. Identify potentially affected tests.
5. Distinguish identified tests from tests that could not be identified.

**Output:** A list of potentially affected tests and associated evidence.

> **Note**
>
> Identifying potentially affected tests does not mean the system has executed those tests or verified that they pass.

## Milestone 3.4 – Release Risk Scoring

**Objective:** Calculate an explainable release risk assessment.

1. Define risk factors.
2. Assign weights to relevant factors.
3. Calculate a numerical score.
4. Classify the result.
5. Generate deterministic risk explanations.
6. Generate prioritized recommendations.

**Initial risk factors:**

- Number of changed files.
- Number of indirectly affected files.
- Affected-test information.
- Newly unresolved imports.

**Output:**

- Risk score.
- Risk category.
- Contributing risk factors.
- Recommendations.

> **Design principle**
>
> The system uses deterministic rules for risk calculation. AI does not change the score or category.

## Milestone 3.5 – Evidence-Based Explanation Engine

**Objective:** Ensure every generated explanation is connected to actual analysis evidence.

### 3.5.1 Structured Evidence Model

Define structured evidence records for analysis findings.

### 3.5.2 Dependency-Path Evidence

Represent how changed files are connected to affected files.

### 3.5.3 Deterministic Explanation Engine

Generate rule-based explanations from the evidence.

### 3.5.4 AI Provider Integration

1. Define a common AI provider interface.
2. Design system and user prompts.
3. Integrate Gemini.
4. Integrate Ollama.
5. Implement provider fallback.
6. Connect AI generation to the API.

**Provider order:**

```text
Gemini → Ollama → Deterministic Explanation
```

### 3.5.5 AI Output Validation

1. Define a shared JSON Schema.
2. Validate generated output.
3. Validate allowed evidence types.
4. Validate evidence references.
5. Preserve deterministic evidence coverage.
6. Reject missing or duplicated statements.

> **Phase 3 deliverable**
>
> A working backend analysis engine that compares Git commits, analyzes dependencies, identifies potential test impact, calculates release risk, and produces evidence-grounded explanations.

# 6. Phase 4 – Frontend Dashboard and API Integration

**Status: Frontend implemented; end-to-end verification pending**

**Objective:** Build a user-friendly interface through which developers can use the analysis engine. The backend currently contains the core analysis logic; Phase 4 makes it accessible through a dashboard.

### Phase 4 implementation plan

1. Keep the existing React, TypeScript and Vite setup; use a small component structure rather than adding a UI framework.
2. Create a public home page and a clearly labeled demo entry/sign-out flow. Do not imply that authentication exists until a backend auth service is implemented.
3. Add a typed API client for the existing commit-analysis endpoint, including input checks, response validation, loading states and surfaced API errors.
4. Build the dashboard in layers: commit comparison, overall risk and metrics, changed files, risk factors, affected files and tests, unresolved imports, then evidence-linked guidance and AI provider status.
5. Make the layouts responsive and keyboard accessible; use only the analysis response for results rather than inventing saved history or repository configuration.
6. Validate the frontend production build and API integration tests, then complete a browser-based end-to-end check against a configured demo repository.

### Phase 4 implementation structure

```text
apps/web/src/
├── components/
│   ├── Dashboard.tsx       # Commit form and analysis results
│   ├── HomePage.tsx        # Public product page and demo entry
│   ├── Icon.tsx            # Small shared inline icon set
│   └── Sidebar.tsx         # Workspace navigation and demo sign-out
├── services/
│   └── analysis.ts         # API request and response types/validation
├── App.tsx                 # Home/workspace shell and demo session
├── App.css                 # Page and responsive component styles
└── index.css               # Global styles and design tokens
```

The current backend accepts base and target commit SHAs and uses its server-configured repository (`DEMO_REPO_PATH`); repository selection is not exposed in the web client. The demo sign-in is client-side presentation only, and neither users nor analysis history are persisted. These are intentional Phase 5/authentication follow-ups, not production authentication or storage.

## Milestone 4.1 – API Integration

1. Inspect the existing API endpoints.
2. Ensure the complete analyzeChangeImpact() workflow is connected.
3. Validate request parameters.
4. Return the complete analysis result.
5. Handle errors consistently.
6. Test the endpoint independently.

## Milestone 4.2 – Frontend Project Setup

1. Set up React.
2. Configure TypeScript.
3. Set up Vite.
4. Configure routing if required.
5. Create a reusable component structure.
6. Configure API communication.

## Milestone 4.3 – Analysis Input Interface

Create an interface where users can:

- Enter a repository path or select a configured repository.
- Enter the base commit.
- Enter the target commit.
- Start the analysis.
- View loading and error states.

## Milestone 4.4 – Analysis Results Dashboard

Display:

- Changed files.
- Added, modified, deleted and renamed files.
- Directly affected files.
- Indirectly affected files.
- Dependency paths.
- Potentially affected tests.
- Newly unresolved imports.

## Milestone 4.5 – Risk Visualization

Display the risk assessment in a clear format. Suggested dashboard components (illustrative examples):

| **Component** | **Illustrative example** |
|---------------|--------------------------|
| Risk score    | 26 / 100                 |
| Risk category | Moderate                 |

Other visualizations:

- Risk factor breakdown.
- Changed-file summary.
- Dependency impact graph.
- Test coverage information.

## Milestone 4.6 – AI Explanation Display

Display:

- AI-generated summary.
- Impact explanations.
- Risk explanations.
- Recommendations.
- Explanation source (Gemini, Ollama or deterministic).

The user should be able to distinguish an AI-generated explanation from a deterministic fallback.

## Milestone 4.7 – Frontend and Backend Integration Testing

1. Connect the dashboard to the API.
2. Test valid commit comparisons.
3. Test invalid commit inputs.
4. Test API failures.
5. Test AI provider fallback.
6. Verify the dashboard displays the correct analysis.

> **Phase 4 deliverable**
>
> An interactive web dashboard connected to the existing analysis engine.

**Implementation outcome:** The home page, demo workspace shell, responsive dashboard, typed analysis request, input/response validation, changed-file filters, risk visualization, dependency/test findings, recommendations, and AI/deterministic status are implemented. The frontend production build and API integration tests pass. A local browser-to-API comparison was also verified with a configured `DEMO_REPO_PATH`.

# 7. Phase 5 – Database and Persistent Storage

**Objective:** Store important application data so that users do not lose their analysis history when the application restarts.

PostgreSQL was planned for this phase, rather than introducing database complexity before the core analysis engine was working.

## Milestone 5.1 – Database Design

Identify the required entities:

- Users (if authentication is included).
- Projects.
- Repository configurations.
- Analysis history.
- Analysis results.
- AI explanation records.

## Milestone 5.2 – PostgreSQL Integration

1. Configure PostgreSQL.
2. Create database schema.
3. Configure database connections.
4. Implement migrations.
5. Add data access modules.
6. Handle database errors.

## Milestone 5.3 – Save Analysis History

1. Save completed analysis records.
2. Store base and target commit information.
3. Store risk scores and categories.
4. Store evidence and explanations.
5. Retrieve previous analysis results.

## Milestone 5.4 – Project Management

1. Register repositories.
2. List configured projects.
3. View project-specific analysis history.
4. Remove or update project configurations.

> **Phase 5 deliverable**
>
> Persistent storage and project-level analysis history.

# 8. Phase 6 – Advanced Analysis and Intelligence

**Objective:** Improve the depth and usefulness of the analysis beyond the initial rule-based implementation. This phase should be developed only after the basic dashboard and persistence workflow are stable.

## Milestone 6.1 – Advanced Dependency Analysis

Possible improvements:

- More complete language and import support.
- Better module resolution.
- Package-level dependency analysis.
- Improved handling of dynamic imports.
- More accurate test-to-component mapping.

## Milestone 6.2 – Historical Release Analysis

1. Compare previous release analyses.
2. Track recurring risk factors.
3. Identify frequently affected components.
4. Compare risk trends across commits.
5. Display historical changes.

## Milestone 6.3 – AI Explanation Improvements

1. Evaluate explanation quality.
2. Improve prompts using representative evidence.
3. Compare Gemini and Ollama outputs.
4. Reduce unnecessary repetition.
5. Improve actionable recommendations.
6. Preserve strict evidence validation.

## Milestone 6.4 – Retrieval-Augmented Generation (RAG)

*This is an optional advanced extension.*

1. Collect relevant repository documentation.
2. Generate document embeddings.
3. Store embeddings in pgvector.
4. Retrieve relevant context.
5. Supply retrieved context to the AI.
6. Ensure generated claims remain traceable to approved sources.

**Why RAG?** A standard AI prompt uses the evidence explicitly supplied to it. RAG could additionally retrieve relevant project documentation and architectural context. For example, if a changed file is part of the authentication module, the system could retrieve relevant documentation describing that module.

> **Design principle**
>
> RAG should extend the existing evidence model, not bypass it.

## Milestone 6.5 – Advanced Risk Intelligence

Possible future improvements:

- Historical risk trends.
- Repository-specific risk patterns.
- Better confidence and uncertainty reporting.
- More detailed dependency impact summaries.
- Evidence-based release recommendations.

> **Phase 6 deliverable**
>
> More context-aware and informative release impact analysis.

# 9. Phase 7 – Testing, Security and Optimization

**Objective:** Make the application more reliable, secure and efficient.

## Milestone 7.1 – Unit Testing

Test individual modules:

- Git diff parser.
- Dependency analyzer.
- Test impact analyzer.
- Risk scoring.
- Evidence generation.
- AI validation.

## Milestone 7.2 – Integration Testing

Test interactions between:

- API and analysis engine.
- API and AI providers.
- API and database.
- Frontend and API.

## Milestone 7.3 – End-to-End Testing

Test complete user workflows:

| **Step** | **Action**             |
|----------|------------------------|
| 1        | Select repository      |
| 2        | Enter commits          |
| 3        | Start analysis         |
| 4        | Analyze Git changes    |
| 5        | Calculate release risk |
| 6        | Generate explanation   |
| 7        | Display results        |

## Milestone 7.4 – Security

Important security considerations:

- Validate user inputs.
- Protect API keys.
- Avoid command injection when executing Git commands.
- Restrict repository access.
- Avoid exposing sensitive repository information.
- Apply appropriate API access controls if authentication is introduced.
- Validate uploaded or supplied data.
- Protect database credentials.

## Milestone 7.5 – Performance Optimization

- Optimize dependency graph traversal.
- Avoid repeated Git operations.
- Reduce unnecessary API calls.
- Configure timeouts.
- Handle large repositories efficiently.
- Add caching where appropriate.

> **Phase 7 deliverable**
>
> Tested, secure and optimized application.

# 10. Phase 8 – Deployment and Documentation

**Objective:** Prepare the application for practical use and project presentation.

## Milestone 8.1 – Production Configuration

1. Configure production environment variables.
2. Prepare production builds.
3. Configure API deployment.
4. Configure frontend deployment.
5. Configure database deployment.
6. Set up logging and error monitoring.

## Milestone 8.2 – Deployment

Possible deployment options:

| **Component** | **Possible platform**          |
|---------------|--------------------------------|
| Frontend      | Vercel or Netlify              |
| Backend       | Render or Railway              |
| Database      | Supabase or managed PostgreSQL |
| Source code   | GitHub                         |

> **Important**
>
> The local Ollama provider requires a suitable machine or hosted environment with Ollama installed. It should not be assumed that a standard frontend hosting platform can run the local model.

## Milestone 8.3 – Documentation

Prepare:

- Project README.
- System architecture diagram.
- Database schema.
- API documentation.
- Installation instructions.
- Configuration instructions.
- Testing report.
- User guide.
- Known limitations.

## Milestone 8.4 – Final Demonstration

Prepare a demonstration showing:

1. Repository selection.
2. Commit comparison.
3. Changed-file identification.
4. Dependency impact analysis.
5. Risk scoring.
6. AI explanation generation.
7. Provider fallback.
8. Dashboard visualization.

> **Phase 8 deliverable**
>
> A deployable, documented, demonstrable application.

# 11. Overall Milestone Tracking

Consolidated roadmap in a compact tracking format:

| **Phase**                 | **Main deliverable**                 | **Current status**     |
|---------------------------|--------------------------------------|------------------------|
| 1\. Planning              | Requirements and scope               | Foundation established |
| 2\. Architecture          | Repository and backend setup         | Core setup completed   |
| 3\. Analysis Engine       | Complete backend analysis workflow   | Completed              |
| 4\. Dashboard             | React UI and API integration         | Implemented; local E2E verified |
| 5\. Database              | Persistent analysis history          | Planned                |
| 6\. Advanced Intelligence | Advanced analysis and RAG            | Planned                |
| 7\. Quality               | Testing, security, optimization      | Planned                |
| 8\. Deployment            | Production release and documentation | Planned                |

# 12. Recommended Development Order

A common mistake in software projects is trying to implement every advanced feature before the basic application works end to end. For this project, the recommended sequence is:

### First: Build a working product

1. Complete the API integration.
2. Build the React dashboard.
3. Display the complete analysis results.
4. Verify the complete user workflow.

### Second: Make it persistent

1. Integrate PostgreSQL.
2. Store repositories and analysis history.

### Third: Improve intelligence

1. Improve dependency and test analysis.
2. Evaluate AI explanation quality.
3. Add RAG if it provides measurable value.

### Fourth: Prepare for real usage

1. Perform security and performance testing.
2. Deploy the application.
3. Complete documentation and demonstration.

# 13. Important Scope Decisions

A few features should remain optional rather than becoming mandatory requirements too early:

| **Feature**              | **Recommendation**                                                    |
|--------------------------|-----------------------------------------------------------------------|
| Authentication           | Add if multiple users or hosted access require it                     |
| PostgreSQL               | Include for persistent project and analysis history                   |
| RAG with pgvector        | Advanced extension, not required for the first usable version         |
| Python/ML                | Not required for the current deterministic risk engine                |
| CI/CD integration        | Future extension                                                      |
| IDE integration          | Future extension                                                      |
| Automatic test execution | Future extension; current test impact analysis does not execute tests |

This keeps the project focused and prevents unnecessary complexity.

# 14. Definition of Project Completion

The project is ready for its first complete release when a developer can:

- Configure or select a Git repository.
- Enter two valid commit references.
- Receive a complete change analysis.
- View affected components and potential test impact.
- Understand the calculated release risk.
- Read evidence-grounded explanations and recommendations.
- See which explanation provider was used.
- Retrieve previous analyses if persistence is implemented.
- Receive meaningful errors when an operation fails.

> **Recommendation**
>
> Treat Phase 4 as the immediate priority. The first goal is a complete working flow from the React dashboard to the analysis engine and back. RAG and advanced ML should not be started before this basic product is usable. This roadmap serves as the master development plan, with individual milestones tracked as implementation progresses.
