# LoomX - Fabric Defect Detection System

LoomX is an AI-powered automated inspection system designed to detect and classify fabric defects in real-time. Utilizing the YOLOv8 object detection model and a Flask web interface, it helps replace manual inspection with high-precision automation.

## Features

-   **AI Analysis**: Automatically detects holes, stains, weaving defects, and knots.
-   **Visual Feedback**: Draws bounding boxes around detected defects on the image.
-   **Scoring System**: calculates defect points based on the size of the defect (4-point system).
-   **Reporting**: Generates a downloadable PDF report with defect details and images.
-   **User Interface**: Modern, responsive web interface for easy uploading and viewing results.

## Tech Stack

-   **Backend**: Python, Flask
-   **AI Model**: YOLOv8 (Ultralytics)
-   **Frontend**: HTML5, CSS3, JavaScript (Vanilla)
-   **PDF Generation**: FPDF

## Prerequisites

-   Python 3.8 or higher
-   pip (Python package manager)

## Installation

1.  **Clone the repository:**
    ```bash
    git clone <repository-url>
    cd LoomX
    ```

2.  **Create and activate a virtual environment (optional but recommended):**
    ```bash
    python -m venv .venv
    # Windows
    .venv\Scripts\activate
    # macOS/Linux
    source .venv/bin/activate
    ```

3.  **Install dependencies:**
    ```bash
    pip install -r requirements.txt
    ```

4.  **Model File:**
    Ensure the `best.pt` YOLO model file is present in the root directory.

## Usage

1.  **Start the application:**
    ```bash
    python app.py
    ```

2.  **Access the interface:**
    Open your web browser and navigate to:
    `http://localhost:5000`

3.  **Analyze Fabric:**
    -   Click "Choose File" or drag and drop a fabric image.
    -   The system will process the image and display defects.
    -   Click "Export Report" to download a PDF summary.

## Project Structure

-   `app.py`: Main Flask application server.
-   `best.pt`: Trained YOLOv8 model weights.
-   `index.html`: Main frontend interface.
-   `script.js`: Frontend logic for uploads and canvas rendering.
-   `styles.css`: Application styling.
-   `uploads/`: Temporary directory for uploaded and processed images (created at runtime).
-   `runs/`: Directory where Ultralytics saves prediction results (ignored in git).

## License

[MIT](LICENSE)
