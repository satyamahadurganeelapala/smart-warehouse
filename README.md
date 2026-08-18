# SmartFulfill — Smart Warehouse Operations & Order Fulfillment

A hackathon-ready warehouse management prototype focused on **decision support**, not just CRUD.

## Features
- Inventory and stock monitoring
- Order priority management
- Smart inventory allocation decisions
- Picking workspace and route optimization recommendation
- Packing and quality control workflow
- Exception → Decision → Resolution
- Dispatch tracking
- Operational analytics and bottleneck detection
- Mock/sample warehouse data in SQLite
- FastAPI backend serving the complete frontend

## Run locally

### 1. Install Python
Python 3.10+ recommended.

### 2. Open a terminal in this folder

Windows:
```bash
cd smart-warehouse
python -m venv .venv
.venv\Scripts\activate
pip install -r backend\requirements.txt
python -m uvicorn backend.main:app --reload
```

If `python` does not work, try `py`:
```bash
py -m venv .venv
.venv\Scripts\activate
py -m pip install -r backend\requirements.txt
py -m uvicorn backend.main:app --reload
```

Then open:
http://127.0.0.1:8000

### GitHub
The whole folder can be uploaded to GitHub. Do not upload `.venv/`.

## Demo story
Use order `ORD-1001` to demonstrate the competitive twist:
- It is Critical priority.
- It needs 10 keyboards.
- Only 7 are available.
- SmartFulfill recommends partial allocation of 7, backordering 3, and replenishment.

The **Smart Decision** button exposes the decision engine for each order.
