from flask import Flask, request, jsonify, send_file, send_from_directory
from ultralytics import YOLO
from fpdf import FPDF
import os
import uuid

# Optional: OpenCV is imported by ultralytics where needed, so we don't have to import cv2 explicitly

app = Flask(
    __name__,
    static_folder='.',
    static_url_path=''
)

# Ensure uploads directory exists
os.makedirs('uploads', exist_ok=True)
app.add_url_rule('/uploads/<path:filename>', endpoint='uploads', view_func=lambda filename: send_from_directory('uploads', filename))

# Load model once at startup
# Ensure 'best.pt' is placed in the project directory or provide an absolute path
model = YOLO("best.pt")

# Fabric parameters
FABRIC_WIDTH_INCHES = 60
CLASS_NAME_MAP = {
    0: 'Hole',
    1: 'Stain',
    2: 'Weaving Defect',
    3: 'Knot'
}


def pixel_to_inches(pixels: float, fabric_width_pixels: float) -> float:
    return (pixels / fabric_width_pixels) * FABRIC_WIDTH_INCHES


def get_points(size_in_inches: float) -> int:
    if size_in_inches <= 3:
        return 1
    elif size_in_inches <= 6:
        return 2
    elif size_in_inches <= 9:
        return 3
    else:
        return 4


@app.route('/')
def index():
    return send_from_directory('.', 'index.html')


def _run_detection_and_report(saved_image_path: str):
    """Run model prediction and compute defects, points, decision, and annotated image path."""
    results = model.predict(source=saved_image_path, conf=0.25, save=True)
    res = results[0]
    orig_height, orig_width = res.orig_shape[0], res.orig_shape[1]
    fabric_width_pixels = orig_width

    defects = []
    total_points = 0
    defect_counts = {name: 0 for name in CLASS_NAME_MAP.values()}
    for box in res.boxes:
        cls = int(box.cls.cpu().numpy())
        defect_type = CLASS_NAME_MAP.get(cls, str(model.names.get(cls, str(cls))))
        x1, y1, x2, y2 = [float(v) for v in box.xyxy[0].cpu().numpy()]
        w, h = x2 - x1, y2 - y1
        size_in_inches = pixel_to_inches(max(float(w), float(h)), float(fabric_width_pixels))
        points = get_points(size_in_inches)

        defects.append({
            "defect_type": defect_type,
            "size_inches": round(size_in_inches, 2),
            "points": points,
            "bbox": {"x1": round(x1, 2), "y1": round(y1, 2), "x2": round(x2, 2), "y2": round(y2, 2)}
        })
        total_points += points
        defect_counts[defect_type] = defect_counts.get(defect_type, 0) + 1

    decision = "ACCEPT" if total_points <= 40 else "REJECT"

    # Save annotated image (Ultralytics saves automatically to runs/..., but we also save here)
    output_image = os.path.join('uploads', f"result_{os.path.basename(saved_image_path)}")
    try:
        res.save(filename=output_image)
    except Exception:
        pass

    # Fabric area in square inches (approximate using aspect ratio of original image)
    height_inches = FABRIC_WIDTH_INCHES * (orig_height / orig_width) if orig_width else 0
    fabric_area_sq_in = FABRIC_WIDTH_INCHES * height_inches if height_inches else 0
    defect_rate = (total_points / fabric_area_sq_in * 100) if fabric_area_sq_in else 0

    return defects, total_points, decision, output_image, defect_counts, defect_rate, fabric_area_sq_in


@app.route('/analyze', methods=['POST'])
def analyze():
    if 'image' not in request.files:
        return jsonify({"error": "No image file provided with key 'image'"}), 400

    file = request.files['image']
    if file.filename == '':
        return jsonify({"error": "Empty filename"}), 400

    filename = f"{uuid.uuid4()}.jpg"
    filepath = os.path.join('uploads', filename)
    file.save(filepath)

    defects, total_points, decision, output_image, defect_counts, defect_rate, fabric_area_sq_in = _run_detection_and_report(filepath)

    # Build public URL to annotated image
    annotated_url = f"/uploads/{os.path.basename(output_image)}" if os.path.exists(output_image) else None

    return jsonify({
        "defects": defects,
        "total_points": total_points,
        "decision": decision,
        "annotated_image_url": annotated_url,
        "defect_counts": defect_counts,
        "defect_rate": round(defect_rate, 4),
        "fabric_area_sq_in": round(fabric_area_sq_in, 2)
    })


@app.route('/upload', methods=['POST'])
def upload():
    if 'image' not in request.files:
        return jsonify({"error": "No image file provided with key 'image'"}), 400

    file = request.files['image']
    if file.filename == '':
        return jsonify({"error": "Empty filename"}), 400

    filename = f"{uuid.uuid4()}.jpg"
    filepath = os.path.join('uploads', filename)
    file.save(filepath)

    defects, total_points, decision, output_image, defect_counts, defect_rate, fabric_area_sq_in = _run_detection_and_report(filepath)

    # Generate PDF report
    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("Arial", "B", 14)
    pdf.cell(200, 10, "Fabric Defect Report", ln=True, align="C")
    pdf.set_font("Arial", "", 12)
    pdf.cell(200, 8, f"Upload ID: {filename}", ln=True)
    pdf.cell(200, 8, f"Date & Time: ", ln=True)
    pdf.cell(200, 8, f"Fabric Type: ", ln=True)
    pdf.ln(4)

    # Summary
    pdf.set_font("Arial", "B", 12)
    pdf.cell(200, 8, "Defect Analysis", ln=True)
    pdf.set_font("Arial", "", 12)
    pdf.cell(200, 8, f"Total Defects Detected: {len(defects)}", ln=True)
    pdf.cell(200, 8, f"Total Defect Points: {total_points}", ln=True)
    pdf.cell(200, 8, f"Defect Rate: {round(defect_rate, 4)}% (points / area)", ln=True)
    pdf.cell(200, 8, f"Industry Threshold: 40 pts / 100 yards", ln=True)
    pdf.cell(200, 8, f"Result: {decision}", ln=True)
    pdf.ln(4)

    # Defect breakdown table
    pdf.set_font("Arial", "B", 12)
    pdf.cell(80, 8, "Defect Type", 1)
    pdf.cell(30, 8, "Count", 1, ln=True)
    pdf.set_font("Arial", "", 12)
    for dtype in [CLASS_NAME_MAP[3], CLASS_NAME_MAP[1], CLASS_NAME_MAP[0], CLASS_NAME_MAP[2]]:
        pdf.cell(80, 8, dtype, 1)
        pdf.cell(30, 8, str(defect_counts.get(dtype, 0)), 1, ln=True)
    pdf.ln(4)

    # Defect details with bounding boxes
    pdf.set_font("Arial", "B", 12)
    pdf.cell(200, 8, "Defect Locations (x1, y1, x2, y2)", ln=True)
    pdf.set_font("Arial", "", 12)
    for idx, d in enumerate(defects, start=1):
        bbox = d.get("bbox", {})
        coords = f"({bbox.get('x1', 0)}, {bbox.get('y1', 0)}, {bbox.get('x2', 0)}, {bbox.get('y2', 0)})"
        pdf.cell(200, 6, f"Defect {idx} - {d['defect_type']}: {coords} | Size: {d['size_inches']} in | Points: {d['points']}", ln=True)
    pdf.ln(4)

    # Append annotated image if available
    if os.path.exists(output_image):
        try:
            pdf.ln(5)
            pdf.image(output_image, x=10, y=None, w=180)
        except Exception:
            pass

    pdf_path = os.path.join('uploads', f"report_{filename}.pdf")
    pdf.output(pdf_path)

    return send_file(pdf_path, as_attachment=True, download_name=f"fabric_report_{filename}.pdf")


if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)



