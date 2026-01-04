// Global variables
let uploadedImage = null;
let canvas = null;
let ctx = null;
let defects = [];
let zoomLevel = 1;
let panX = 0;
let panY = 0;
let isDragging = false;
let lastMouseX = 0;
let lastMouseY = 0;

// DOM elements
const uploadArea = document.getElementById('uploadArea');
const fileInput = document.getElementById('fileInput');
const uploadBtn = document.getElementById('uploadBtn');
const analysisSection = document.getElementById('analysisSection');
const fabricCanvas = document.getElementById('fabricCanvas');
const canvasOverlay = document.getElementById('canvasOverlay');
const loadingOverlay = document.getElementById('loadingOverlay');
const totalDefectsEl = document.getElementById('totalDefects');
const defectRateEl = document.getElementById('defectRate');
const defectListEl = document.getElementById('defectList');
const analyzeBtn = document.getElementById('analyzeBtn');
const exportBtn = document.getElementById('exportBtn');
const zoomInBtn = document.getElementById('zoomIn');
const zoomOutBtn = document.getElementById('zoomOut');
const resetViewBtn = document.getElementById('resetView');

// Initialize the application
document.addEventListener('DOMContentLoaded', function() {
    initializeCanvas();
    setupEventListeners();
});

// Initialize canvas
function initializeCanvas() {
    canvas = fabricCanvas;
    ctx = canvas.getContext('2d');
    
    // Set canvas size
    canvas.width = 800;
    canvas.height = 600;
    
    // Draw placeholder
    drawPlaceholder();
}

// Draw placeholder when no image is loaded
function drawPlaceholder() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Background
    ctx.fillStyle = 'rgba(30, 41, 59, 0.5)'; // Darker transparent background
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // Border
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)'; // Subtle border
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 5]);
    ctx.strokeRect(20, 20, canvas.width - 40, canvas.height - 40);
    ctx.setLineDash([]);
    
    // Icon
    ctx.fillStyle = '#475569';
    ctx.font = '48px FontAwesome';
    ctx.textAlign = 'center';
    ctx.fillText('📷', canvas.width / 2, canvas.height / 2 - 20);
    
    // Text
    ctx.fillStyle = '#94a3b8';
    ctx.font = '18px Inter, sans-serif';
    ctx.fillText('Upload a fabric image to begin analysis', canvas.width / 2, canvas.height / 2 + 30);
}

// Setup event listeners
function setupEventListeners() {
    // Upload area events
    uploadArea.addEventListener('click', () => fileInput.click());
    uploadArea.addEventListener('dragover', handleDragOver);
    uploadArea.addEventListener('dragleave', handleDragLeave);
    uploadArea.addEventListener('drop', handleDrop);
    
    // File input
    fileInput.addEventListener('change', handleFileSelect);
    
    // Upload button
    uploadBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        fileInput.click();
    });
    
    // Analysis button
    analyzeBtn.addEventListener('click', analyzeImage);
    
    // Export button
    exportBtn.addEventListener('click', exportReport);
    
    // Canvas controls
    zoomInBtn.addEventListener('click', () => zoomCanvas(1.2));
    zoomOutBtn.addEventListener('click', () => zoomCanvas(0.8));
    resetViewBtn.addEventListener('click', resetCanvasView);
    
    // Canvas mouse events for panning
    canvas.addEventListener('mousedown', handleMouseDown);
    canvas.addEventListener('mousemove', handleMouseMove);
    canvas.addEventListener('mouseup', handleMouseUp);
    canvas.addEventListener('wheel', handleWheel);
    
    // Prevent context menu on canvas
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

// Handle drag over
function handleDragOver(e) {
    e.preventDefault();
    uploadArea.classList.add('dragover');
}

// Handle drag leave
function handleDragLeave(e) {
    e.preventDefault();
    uploadArea.classList.remove('dragover');
}

// Handle file drop
function handleDrop(e) {
    e.preventDefault();
    uploadArea.classList.remove('dragover');
    
    const files = e.dataTransfer.files;
    if (files.length > 0) {
        handleFile(files[0]);
    }
}

// Handle file selection
function handleFileSelect(e) {
    const file = e.target.files[0];
    if (file) {
        handleFile(file);
    }
}

// Handle file upload
function handleFile(file) {
    if (!file.type.startsWith('image/')) {
        alert('Please select a valid image file.');
        return;
    }
    
    const reader = new FileReader();
    reader.onload = function(e) {
        const img = new Image();
        img.onload = function() {
            uploadedImage = img;
            displayImage(img);
            showAnalysisSection();
        };
        img.src = e.target.result;
    };
    reader.readAsDataURL(file);
}

// Display uploaded image
function displayImage(img) {
    // Calculate dimensions to fit canvas while maintaining aspect ratio
    const maxWidth = canvas.width - 40;
    const maxHeight = canvas.height - 40;
    
    let { width, height } = calculateImageDimensions(img.width, img.height, maxWidth, maxHeight);
    
    // Center the image
    const x = (canvas.width - width) / 2;
    const y = (canvas.height - height) / 2;
    
    // Clear canvas and draw image
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, x, y, width, height);
    
    // Store image dimensions for later use
    canvas.imageData = { img, x, y, width, height };
}

// Calculate image dimensions maintaining aspect ratio
function calculateImageDimensions(imgWidth, imgHeight, maxWidth, maxHeight) {
    const aspectRatio = imgWidth / imgHeight;
    
    let width = maxWidth;
    let height = maxWidth / aspectRatio;
    
    if (height > maxHeight) {
        height = maxHeight;
        width = maxHeight * aspectRatio;
    }
    
    return { width, height };
}

// Show analysis section
function showAnalysisSection() {
    analysisSection.style.display = 'block';
    analysisSection.classList.add('fade-in');
    
    // Scroll to analysis section
    analysisSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Analyze image via backend model
function analyzeImage() {
    if (!uploadedImage) {
        alert('Please upload an image first.');
        return;
    }

    // Reconstruct a Blob from the canvas image source for upload
    const dataUrl = canvas.imageData?.img?.src;
    if (!dataUrl) {
        alert('No image data available. Please re-upload the image.');
        return;
    }

    fetch(dataUrl)
        .then(res => res.blob())
        .then(blob => {
            const formData = new FormData();
            formData.append('image', new File([blob], 'upload.jpg', { type: blob.type || 'image/jpeg' }));

            showLoadingOverlay();

            // First, analyze to get annotated image and details
            return fetch('/analyze', {
                method: 'POST',
                body: formData
            });
        })
        .then(async response => {
            if (!response.ok) {
                const text = await response.text();
                throw new Error(text || 'Upload failed');
            }
            return response.json();
        })
        .then(data => {
            // Update UI: draw annotated image
            if (data.annotated_image_url) {
                const annotatedImg = new Image();
                annotatedImg.onload = function() {
                    uploadedImage = annotatedImg;
                    displayImage(annotatedImg);
                };
                annotatedImg.src = data.annotated_image_url + `?t=${Date.now()}`; // bust cache
            }

            // Populate summary panel from backend data
            defects = (data.defects || []).map((d, i) => ({
                id: i,
                type: d.defect_type,
                color: '#e74c3c',
                severity: 'n/a',
                x: 0,
                y: 0,
                width: 0,
                height: 0
            }));
            totalDefectsEl.textContent = defects.length;
            defectRateEl.textContent = `${data.total_points || 0} pts`;
            defectListEl.innerHTML = '';
            const defectCounts = {};
            defects.forEach(def => { defectCounts[def.type] = (defectCounts[def.type] || 0) + 1; });
            Object.entries(defectCounts).forEach(([type, count]) => {
                const div = document.createElement('div');
                div.className = 'defect-item';
                div.innerHTML = `<span class="defect-name">${type}</span><span class="defect-count">${count}</span>`;
                defectListEl.appendChild(div);
            });
        })
        .catch(err => {
            console.error(err);
            alert('Analysis failed. Ensure the backend is running and the model file exists.');
        })
        .finally(() => {
            hideLoadingOverlay();
        });
}

// Generate simulated defects
function generateSimulatedDefects() {
    const defectTypes = [
        { name: 'Hole', color: '#e74c3c', severity: 'high' },
        { name: 'Stain', color: '#f39c12', severity: 'medium' },
        { name: 'Tear', color: '#e67e22', severity: 'high' },
        { name: 'Discoloration', color: '#9b59b6', severity: 'low' },
        { name: 'Pilling', color: '#94a3b8', severity: 'low' },
        { name: 'Warp', color: '#16a085', severity: 'medium' }
    ];
    
    const numDefects = Math.floor(Math.random() * 8) + 2; // 2-9 defects
    const generatedDefects = [];
    
    for (let i = 0; i < numDefects; i++) {
        const type = defectTypes[Math.floor(Math.random() * defectTypes.length)];
        const x = Math.random() * (canvas.imageData.width - 50) + canvas.imageData.x;
        const y = Math.random() * (canvas.imageData.height - 50) + canvas.imageData.y;
        const width = Math.random() * 40 + 20;
        const height = Math.random() * 40 + 20;
        
        generatedDefects.push({
            id: i,
            type: type.name,
            color: type.color,
            severity: type.severity,
            x: x,
            y: y,
            width: width,
            height: height
        });
    }
    
    return generatedDefects;
}

// Draw defects on canvas
function drawDefects() {
    if (!canvas.imageData || !defects.length) return;
    
    // Redraw the image
    const { img, x, y, width, height } = canvas.imageData;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, x, y, width, height);
    
    // Draw defect bounding boxes
    defects.forEach(defect => {
        // Bounding box
        ctx.strokeStyle = defect.color;
        ctx.lineWidth = 3;
        ctx.setLineDash([5, 5]);
        ctx.strokeRect(defect.x, defect.y, defect.width, defect.height);
        ctx.setLineDash([]);
        
        // Label background
        const labelText = `${defect.type} (${defect.severity})`;
        ctx.font = '12px Inter, sans-serif';
        const textMetrics = ctx.measureText(labelText);
        const labelWidth = textMetrics.width + 8;
        const labelHeight = 16;
        
        ctx.fillStyle = defect.color;
        ctx.fillRect(defect.x, defect.y - labelHeight, labelWidth, labelHeight);
        
        // Label text
        ctx.fillStyle = 'white';
        ctx.textAlign = 'left';
        ctx.fillText(labelText, defect.x + 4, defect.y - 4);
    });
}

// Update summary panel
function updateSummary() {
    const totalDefects = defects.length;
    const defectRate = uploadedImage ? ((totalDefects / (canvas.imageData.width * canvas.imageData.height)) * 10000).toFixed(1) : 0;
    
    totalDefectsEl.textContent = totalDefects;
    defectRateEl.textContent = `${defectRate}%`;
    
    // Group defects by type
    const defectCounts = {};
    defects.forEach(defect => {
        defectCounts[defect.type] = (defectCounts[defect.type] || 0) + 1;
    });
    
    // Update defect list
    defectListEl.innerHTML = '';
    Object.entries(defectCounts).forEach(([type, count]) => {
        const defectItem = document.createElement('div');
        defectItem.className = 'defect-item';
        defectItem.innerHTML = `
            <span class="defect-name">${type}</span>
            <span class="defect-count">${count}</span>
        `;
        defectListEl.appendChild(defectItem);
    });
}

// Show loading overlay
function showLoadingOverlay() {
    loadingOverlay.classList.add('show');
}

// Hide loading overlay
function hideLoadingOverlay() {
    loadingOverlay.classList.remove('show');
}

// Export report
function exportReport() {
    if (!uploadedImage) {
        alert('Please upload an image first.');
        return;
    }

    const dataUrl = canvas.imageData?.img?.src;
    if (!dataUrl) {
        alert('No image data available. Please re-upload the image.');
        return;
    }

    fetch(dataUrl)
        .then(res => res.blob())
        .then(blob => {
            const formData = new FormData();
            formData.append('image', new File([blob], 'upload.jpg', { type: blob.type || 'image/jpeg' }));

            showLoadingOverlay();

            return fetch('/upload', {
                method: 'POST',
                body: formData
            });
        })
        .then(async response => {
            if (!response.ok) {
                const text = await response.text();
                throw new Error(text || 'Export failed');
            }
            return response.blob();
        })
        .then(pdfBlob => {
            const url = URL.createObjectURL(pdfBlob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `fabric-report-${new Date().toISOString().split('T')[0]}.pdf`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        })
        .catch(err => {
            console.error(err);
            alert('Export failed. Ensure the backend is running.');
        })
        .finally(() => {
            hideLoadingOverlay();
        });
}

// Canvas zoom functionality
function zoomCanvas(factor) {
    zoomLevel *= factor;
    zoomLevel = Math.max(0.5, Math.min(3, zoomLevel)); // Limit zoom between 0.5x and 3x
    
    if (uploadedImage && canvas.imageData) {
        redrawCanvas();
    }
}

// Reset canvas view
function resetCanvasView() {
    zoomLevel = 1;
    panX = 0;
    panY = 0;
    
    if (uploadedImage && canvas.imageData) {
        redrawCanvas();
    }
}

// Redraw canvas with current zoom and pan
function redrawCanvas() {
    if (!uploadedImage || !canvas.imageData) return;
    
    const { img, x, y, width, height } = canvas.imageData;
    
    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Save context
    ctx.save();
    
    // Apply transformations
    ctx.translate(panX, panY);
    ctx.scale(zoomLevel, zoomLevel);
    
    // Draw image
    ctx.drawImage(img, x, y, width, height);
    
    // Draw defects if they exist
    if (defects.length) {
        defects.forEach(defect => {
            ctx.strokeStyle = defect.color;
            ctx.lineWidth = 3 / zoomLevel;
            ctx.setLineDash([5, 5]);
            ctx.strokeRect(defect.x, defect.y, defect.width, defect.height);
            ctx.setLineDash([]);
            
            // Label
            const labelText = `${defect.type} (${defect.severity})`;
            ctx.font = `${12 / zoomLevel}px Inter, sans-serif`;
            const textMetrics = ctx.measureText(labelText);
            const labelWidth = textMetrics.width + 8;
            const labelHeight = 16 / zoomLevel;
            
            ctx.fillStyle = defect.color;
            ctx.fillRect(defect.x, defect.y - labelHeight, labelWidth, labelHeight);
            
            ctx.fillStyle = 'white';
            ctx.textAlign = 'left';
            ctx.fillText(labelText, defect.x + 4, defect.y - 4);
        });
    }
    
    // Restore context
    ctx.restore();
}

// Mouse event handlers for canvas panning
function handleMouseDown(e) {
    isDragging = true;
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    canvas.style.cursor = 'grabbing';
}

function handleMouseMove(e) {
    if (!isDragging) return;
    
    const deltaX = e.clientX - lastMouseX;
    const deltaY = e.clientY - lastMouseY;
    
    panX += deltaX;
    panY += deltaY;
    
    lastMouseX = e.clientX;
    lastMouseY = e.clientY;
    
    redrawCanvas();
}

function handleMouseUp(e) {
    isDragging = false;
    canvas.style.cursor = 'grab';
}

function handleWheel(e) {
    e.preventDefault();
    
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    zoomCanvas(delta);
}

// Add some interactive hover effects
document.addEventListener('DOMContentLoaded', function() {
    // Add hover effects to stat cards
    const statCards = document.querySelectorAll('.stat-card');
    statCards.forEach(card => {
        card.addEventListener('mouseenter', function() {
            this.style.transform = 'translateY(-4px) scale(1.02)';
        });
        
        card.addEventListener('mouseleave', function() {
            this.style.transform = 'translateY(0) scale(1)';
        });
    });
    
    // Add hover effects to defect items
    const defectItems = document.querySelectorAll('.defect-item');
    defectItems.forEach(item => {
        item.addEventListener('mouseenter', function() {
            this.style.transform = 'translateX(8px)';
            this.style.boxShadow = '0 4px 15px rgba(0,0,0,0.1)';
        });
        
        item.addEventListener('mouseleave', function() {
            this.style.transform = 'translateX(0)';
            this.style.boxShadow = 'none';
        });
    });
});

// Add keyboard shortcuts
document.addEventListener('keydown', function(e) {
    if (e.ctrlKey || e.metaKey) {
        switch(e.key) {
            case 'o':
                e.preventDefault();
                fileInput.click();
                break;
            case 's':
                e.preventDefault();
                if (defects.length) {
                    exportReport();
                }
                break;
        }
    }
    
    // Zoom with + and - keys
    if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        zoomCanvas(1.2);
    } else if (e.key === '-') {
        e.preventDefault();
        zoomCanvas(0.8);
    } else if (e.key === '0') {
        e.preventDefault();
        resetCanvasView();
    }
});
