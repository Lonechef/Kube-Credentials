# Kube Credential System

## Project Overview

This project implements a simple credential issuance and verification system, named 'Kube Credential', designed as a microservice-based application. It consists of a backend with two Node.js (TypeScript) microservices (Issuance and Verification) and a frontend built with React (TypeScript). The system is containerized using Docker and orchestrated with Kubernetes, demonstrating a full-stack application deployment suitable for cloud environments.

## Architecture

The application follows a microservice architecture with a clear separation of concerns:

-   **Frontend:** A React (TypeScript) single-page application providing user interfaces for issuing and verifying credentials.
-   **Issuance Service (Backend):** A Node.js (TypeScript) Express API responsible for issuing new credentials, persisting them in a shared SQLite database, and handling duplicate issuance requests.
-   **Verification Service (Backend):** A Node.js (TypeScript) Express API responsible for verifying issued credentials against the shared SQLite database.
-   **Shared Database:** A SQLite database (`credentials.db`) used by both backend services for persistence. This is mounted as a Persistent Volume in Kubernetes.

Communication between the frontend and backend services occurs via RESTful API calls.

## Setup Instructions

### Prerequisites

Before you begin, ensure you have the following installed:

-   Node.js (v18 or higher)
-   npm (Node Package Manager)
-   Docker Desktop (or Docker Engine and Docker Compose)
-   kubectl (Kubernetes command-line tool)
-   A Kubernetes cluster (e.g., Minikube, Kind, or a cloud-managed cluster like AWS EKS)

### 1. Clone the Repository

```bash
git clone <repository-url>
cd kube-credential
```

### 2. Backend Setup (Issuance and Verification Services)

Each backend service is located in the `backend/issuance-service` and `backend/verification-service` directories respectively.

#### Install Dependencies

Navigate to each service directory and install dependencies:

```bash
cd backend/issuance-service
npm install
cd ../verification-service
npm install
cd ../..
```

#### Run Locally (for Development/Testing)

To run the backend services locally without Docker:

1.  Ensure the shared data directory exists:
    ```bash
    mkdir -p backend/data
    ```
2.  Start the Issuance Service (in a separate terminal):
    ```bash
    cd backend/issuance-service
    npm run dev
    ```
3.  Start the Verification Service (in another separate terminal):
    ```bash
    cd backend/verification-service
    npm run dev
    ```

    The Issuance Service will run on `http://localhost:3001` and the Verification Service on `http://localhost:3002`.

### 3. Frontend Setup

The frontend application is located in the `frontend` directory.

#### Install Dependencies

```bash
cd frontend
npm install
```

#### Run Locally

To start the frontend development server:

```bash
npm start
```

    The frontend will typically run on `http://localhost:3000`.

### 4. Docker Setup

To build and run the backend services using Docker Compose:

1.  Ensure you are in the `backend` directory:
    ```bash
    cd backend
    ```
2.  Build the Docker images:
    ```bash
    docker-compose build
    ```
3.  Run the services:
    ```bash
    docker-compose up
    ```

    The services will be accessible via `http://localhost:3001` and `http://localhost:3002`.

### 5. Kubernetes Deployment

Kubernetes manifests are located in the `kubernetes` directory.

1.  Ensure your Docker images are pushed to a registry accessible by your Kubernetes cluster (e.g., Docker Hub, AWS ECR). For local clusters like Minikube, you might need to load images directly:
    ```bash
    # Example for Minikube
    minikube image load backend-issuance-service:latest
    minikube image load backend-verification-service:latest
    ```
2.  Apply the Kubernetes manifests:
    ```bash
    cd kubernetes
    kubectl apply -f db-persistent-volume.yaml
    kubectl apply -f issuance-service.yaml
    kubectl apply -f verification-service.yaml
    ```

    You can check the status of your deployments and services using `kubectl get pods`, `kubectl get deployments`, `kubectl get services`.

## API Endpoints

### Issuance Service (`http://localhost:3001`)

-   **`POST /api/issue`**
    -   **Description:** Issues a new credential.
    -   **Request Body (JSON):**
        ```json
        {
          "id": "CRED-001",
          "holderName": "John Doe",
          "credentialType": "Driver License",
          "issuedDate": "2025-10-07"
        }
        ```
    -   **Responses:**
        -   `201 Created`: Credential issued successfully.
        -   `200 OK`: Credential already issued (`alreadyIssued: true`).
        -   `400 Bad Request`: Validation errors.

-   **`GET /health`**
    -   **Description:** Health check endpoint.
    -   **Response:** `200 OK` with `{ status: 'healthy', service: 'issuance-service', workerId: '...' }`

### Verification Service (`http://localhost:3002`)

-   **`POST /api/verify`**
    -   **Description:** Verifies if a credential has been issued.
    -   **Request Body (JSON):**
        ```json
        {
          "id": "CRED-001"
        }
        ```
    -   **Responses:**
        -   `200 OK`: Credential verified (`verified: true`) or details mismatch (`verified: false`).
        -   `404 Not Found`: Credential not found.
        -   `400 Bad Request`: Validation errors.

-   **`POST /api/verify/batch`**
    -   **Description:** Verifies a batch of credentials.
    -   **Request Body (JSON):**
        ```json
        {
          "ids": ["CRED-001", "CRED-002"]
        }
        ```
    -   **Responses:**
        -   `200 OK`: Returns details for found credentials.
        -   `400 Bad Request`: Validation errors.

-   **`GET /health`**
    -   **Description:** Health check endpoint.
    -   **Response:** `200 OK` with `{ status: 'healthy', service: 'verification-service', workerId: '...' }`

## Design Decisions

-   **Microservice Architecture:** Separated issuance and verification logic into distinct services for better scalability, maintainability, and independent deployment.
-   **TypeScript:** Used across the stack for type safety, improved code quality, and better developer experience.
-   **Express.js:** Chosen for backend APIs due to its minimalist and flexible nature for building RESTful services.
-   **React:** Selected for the frontend for its component-based architecture, efficient UI updates, and strong community support.
-   **SQLite Database:** A simple, file-based database was chosen for persistence as per assignment requirements, suitable for a free-tier deployment. A shared volume approach is used for Kubernetes deployment to ensure data persistence and accessibility across services.
-   **Docker:** Containerization provides consistent environments for development, testing, and production, isolating services and their dependencies.
-   **Kubernetes:** Orchestration for managing, scaling, and deploying containerized applications, ensuring high availability and simplified operations.
-   **Unit Testing:** Implemented using Jest and Supertest to ensure the correctness and reliability of backend API endpoints.

## Unit Tests

Unit tests are provided for both backend services to ensure core functionalities and API endpoints work as expected. To run tests:

-   **Issuance Service:**
    ```bash
    cd backend/issuance-service
    npm test
    ```
-   **Verification Service:**
    ```bash
    cd backend/verification-service
    npm test
    ```

## Deployment Notes

-   **Image Registry:** For Kubernetes deployment, ensure your Docker images (`backend-issuance-service:latest`, `backend-verification-service:latest`) are pushed to a container registry (e.g., Docker Hub, AWS ECR) that your Kubernetes cluster can access.
-   **Persistent Volume:** The `hostPath` in `db-persistent-volume.yaml` (`/mnt/data/kube-credential-db`) is suitable for local clusters (Minikube, Kind). For cloud deployments, replace `hostPath` with a cloud-provider-specific storage solution (e.g., `awsElasticBlockStore`, `gcePersistentDisk`).
-   **Ingress:** For external access to the frontend and backend services in a cloud environment, an Ingress controller and Ingress resources would be required. This is not included in the initial manifests but would be a necessary addition for production deployments.

## Contact Information

Saumya
saumyaparikh42@gmail.com
9864676094
