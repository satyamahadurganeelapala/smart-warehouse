from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from pathlib import Path
import sqlite3
from datetime import datetime

BASE = Path(__file__).resolve().parent.parent
DB = BASE / "data" / "warehouse.db"
FRONTEND = BASE / "frontend"

app = FastAPI(title="SmartFulfill Warehouse")

def conn():
    c = sqlite3.connect(DB)
    c.row_factory = sqlite3.Row
    return c

def init_db():
    (BASE / "data").mkdir(exist_ok=True)
    c = conn()
    c.executescript("""
    CREATE TABLE IF NOT EXISTS inventory(
      id INTEGER PRIMARY KEY AUTOINCREMENT, sku TEXT UNIQUE, product TEXT,
      location TEXT, available INTEGER, reserved INTEGER, reorder_level INTEGER,
      category TEXT, price REAL
    );
    CREATE TABLE IF NOT EXISTS orders(
      id INTEGER PRIMARY KEY AUTOINCREMENT, order_no TEXT UNIQUE, customer TEXT,
      priority TEXT, status TEXT, total REAL, created_at TEXT, required_by TEXT
    );
    CREATE TABLE IF NOT EXISTS order_items(
      id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER, sku TEXT,
      quantity INTEGER, allocated INTEGER, picked INTEGER
    );
    CREATE TABLE IF NOT EXISTS exceptions(
      id INTEGER PRIMARY KEY AUTOINCREMENT, order_no TEXT, type TEXT,
      description TEXT, severity TEXT, status TEXT, recommendation TEXT
    );
    CREATE TABLE IF NOT EXISTS activities(
      id INTEGER PRIMARY KEY AUTOINCREMENT, message TEXT, kind TEXT,
      created_at TEXT
    );
    """)
    if c.execute("SELECT COUNT(*) FROM inventory").fetchone()[0] == 0:
        inv = [
          ("SKU-101","Wireless Mouse","A-01-03",42,10,15,"Accessories",799),
          ("SKU-102","Mechanical Keyboard","A-02-01",8,7,15,"Accessories",2499),
          ("SKU-103","24-inch Monitor","B-01-02",0,4,10,"Displays",10999),
          ("SKU-104","HDMI Cable","C-01-04",67,12,20,"Cables",599),
          ("SKU-105","USB-C Hub","C-02-02",14,3,10,"Accessories",1899),
          ("SKU-106","Laptop Stand","B-02-01",23,5,8,"Office",1499),
          ("SKU-107","Webcam","B-03-02",5,2,10,"Electronics",3299),
          ("SKU-108","Bluetooth Speaker","D-01-01",31,4,12,"Audio",2799)
        ]
        c.executemany("""INSERT INTO inventory
          (sku,product,location,available,reserved,reorder_level,category,price)
          VALUES (?,?,?,?,?,?,?,?)""", inv)
        now = datetime.now().isoformat(timespec="minutes")
        orders = [
          ("ORD-1001","Arjun Stores","Critical","Picking",15897,now,"Today 3:00 PM"),
          ("ORD-1002","Tech World","High","Allocated",24990,now,"Today 5:00 PM"),
          ("ORD-1003","Nova Retail","Medium","Pending",12596,now,"Tomorrow 10:00 AM"),
          ("ORD-1004","Campus Mart","Normal","Packing",10999,now,"Tomorrow 2:00 PM"),
          ("ORD-1005","Digital Hub","High","Dispatch Ready",18495,now,"Today 6:00 PM"),
          ("ORD-1006","Prime Electronics","Normal","Pending",7596,now,"Tomorrow 4:00 PM")
        ]
        c.executemany("""INSERT INTO orders
          (order_no,customer,priority,status,total,created_at,required_by)
          VALUES (?,?,?,?,?,?,?)""", orders)
        item_map = {
          "ORD-1001":[("SKU-102",10,7,4),("SKU-104",2,2,2)],
          "ORD-1002":[("SKU-101",5,5,0),("SKU-105",2,2,0)],
          "ORD-1003":[("SKU-103",2,0,0),("SKU-106",1,1,0)],
          "ORD-1004":[("SKU-103",1,1,1)],
          "ORD-1005":[("SKU-104",5,5,5),("SKU-107",2,2,2)],
          "ORD-1006":[("SKU-108",2,2,0),("SKU-101",3,3,0)]
        }
        for no, items in item_map.items():
            oid = c.execute("SELECT id FROM orders WHERE order_no=?", (no,)).fetchone()["id"]
            c.executemany("INSERT INTO order_items(order_id,sku,quantity,allocated,picked) VALUES(?,?,?,?,?)",
                          [(oid,*x) for x in items])
        ex = [
          ("ORD-1001","Stock Shortage","SKU-102 needs 10, only 7 available.","High","Open",
           "Allocate 7 to the critical order, backorder 3, and trigger replenishment."),
          ("ORD-1003","Out of Stock","SKU-103 has zero available units.","Critical","Open",
           "Hold allocation and create a replenishment request for 10 units."),
          ("ORD-1005","Quality Check","One package requires final verification.","Medium","Open",
           "Run QC before dispatch confirmation.")
        ]
        c.executemany("""INSERT INTO exceptions
          (order_no,type,description,severity,status,recommendation)
          VALUES(?,?,?,?,?,?)""", ex)
        c.executemany("INSERT INTO activities(message,kind,created_at) VALUES(?,?,?)", [
          ("Urgent order ORD-1001 partially allocated","warning",now),
          ("ORD-1005 moved to Dispatch Ready","success",now),
          ("SKU-103 detected as out of stock","danger",now),
          ("Batch-pick opportunity found in Zone B","info",now)
        ])
    c.commit()
    c.close()

init_db()

@app.get("/api/dashboard")
def dashboard():
    c=conn()
    data={
      "orders": c.execute("SELECT COUNT(*) n FROM orders").fetchone()["n"],
      "pending": c.execute("SELECT COUNT(*) n FROM orders WHERE status IN ('Pending','Allocated')").fetchone()["n"],
      "picking": c.execute("SELECT COUNT(*) n FROM orders WHERE status='Picking'").fetchone()["n"],
      "dispatch": c.execute("SELECT COUNT(*) n FROM orders WHERE status='Dispatch Ready'").fetchone()["n"],
      "low_stock": c.execute("SELECT COUNT(*) n FROM inventory WHERE available>0 AND available<=reorder_level").fetchone()["n"],
      "out_stock": c.execute("SELECT COUNT(*) n FROM inventory WHERE available=0").fetchone()["n"],
      "exceptions": c.execute("SELECT COUNT(*) n FROM exceptions WHERE status='Open'").fetchone()["n"],
      "fulfillment": 86
    }
    data["activities"]=[dict(x) for x in c.execute("SELECT * FROM activities ORDER BY id DESC LIMIT 8")]
    data["decisions"]=[
      {"title":"Critical allocation decision","text":"ORD-1001 needs 10 keyboards but only 7 are available. Allocate 7 now and backorder 3.","level":"critical"},
      {"title":"Replenishment recommended","text":"SKU-103 is out of stock. Suggested reorder quantity: 10 units.","level":"danger"},
      {"title":"Picking optimization","text":"4 active orders share Zone B. Batch picking can reduce travel time.","level":"info"}
    ]
    c.close(); return data

@app.get("/api/inventory")
def inventory():
    c=conn()
    rows=[dict(x) for x in c.execute("SELECT * FROM inventory ORDER BY available ASC")]
    c.close(); return rows

@app.get("/api/orders")
def orders():
    c=conn()
    rows=[]
    for o in c.execute("SELECT * FROM orders ORDER BY CASE priority WHEN 'Critical' THEN 1 WHEN 'High' THEN 2 WHEN 'Medium' THEN 3 ELSE 4 END, id"):
        d=dict(o)
        d["items"]=[dict(x) for x in c.execute("""SELECT oi.*, i.product, i.location
            FROM order_items oi JOIN inventory i ON i.sku=oi.sku WHERE oi.order_id=?""",(o["id"],))]
        rows.append(d)
    c.close(); return rows

@app.get("/api/exceptions")
def exceptions():
    c=conn(); rows=[dict(x) for x in c.execute("SELECT * FROM exceptions ORDER BY id DESC")]; c.close(); return rows

class StatusUpdate(BaseModel):
    status: str

@app.patch("/api/orders/{order_no}")
def update_order(order_no:str, body:StatusUpdate):
    allowed=["Pending","Allocated","Picking","Packing","Quality Check","Dispatch Ready","Dispatched","On Hold"]
    if body.status not in allowed: raise HTTPException(400,"Invalid status")
    c=conn()
    cur=c.execute("UPDATE orders SET status=? WHERE order_no=?",(body.status,order_no))
    if cur.rowcount==0: raise HTTPException(404,"Order not found")
    c.execute("INSERT INTO activities(message,kind,created_at) VALUES(?,?,?)",
              (f"{order_no} moved to {body.status}","success",datetime.now().isoformat(timespec="minutes")))
    c.commit(); c.close(); return {"ok":True}

@app.post("/api/decide/{order_no}")
def decide(order_no:str):
    c=conn()
    o=c.execute("SELECT * FROM orders WHERE order_no=?",(order_no,)).fetchone()
    if not o: raise HTTPException(404,"Order not found")
    items=c.execute("SELECT * FROM order_items WHERE order_id=?",(o["id"],)).fetchall()
    decisions=[]
    for item in items:
        inv=c.execute("SELECT * FROM inventory WHERE sku=?",(item["sku"],)).fetchone()
        shortage=max(0,item["quantity"]-inv["available"])
        if shortage==0:
            decisions.append(f"{item['sku']}: full allocation recommended.")
        elif o["priority"] in ("Critical","High") and inv["available"]>0:
            decisions.append(f"{item['sku']}: partial allocation of {inv['available']}; backorder {shortage}.")
        else:
            decisions.append(f"{item['sku']}: hold order and replenish {max(shortage,inv['reorder_level'])} units.")
    c.close()
    return {"order":order_no,"priority":o["priority"],"decisions":decisions}

@app.post("/api/reorder/{sku}")
def reorder(sku:str):
    c=conn(); inv=c.execute("SELECT * FROM inventory WHERE sku=?",(sku,)).fetchone()
    if not inv: raise HTTPException(404,"SKU not found")
    qty=max(inv["reorder_level"]*2,20)
    c.execute("INSERT INTO activities(message,kind,created_at) VALUES(?,?,?)",
              (f"Reorder request created: {sku} × {qty}","info",datetime.now().isoformat(timespec="minutes")))
    c.commit(); c.close()
    return {"sku":sku,"quantity":qty,"message":"Replenishment recommendation created."}

app.mount("/static", StaticFiles(directory=FRONTEND), name="static")

@app.get("/")
def home():
    return FileResponse(FRONTEND/"index.html")
