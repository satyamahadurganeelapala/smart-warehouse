const content=document.getElementById('content');
const toast=document.getElementById('toast');
const money=n=>'₹'+Number(n).toLocaleString('en-IN');
const statusClass=s=>{
  if(['Healthy','Dispatched'].includes(s))return'healthy';
  if(['Low','Packing','Picking'].includes(s))return'low';
  if(['Out of Stock','Critical','Open'].includes(s))return'out';
  if(['Dispatch Ready','Allocated'].includes(s))return'info';
  return'neutral';
};
const priorityClass=p=>p.toLowerCase();
function showToast(t){toast.textContent=t;toast.style.display='block';setTimeout(()=>toast.style.display='none',2400)}
async function api(url,opt){let r=await fetch(url,{headers:{'Content-Type':'application/json'},...opt});if(!r.ok)throw Error(await r.text());return r.json()}
function layout(title,sub,body,action=''){return `<div class="title-row"><div><h1>${title}</h1><div class="muted">${sub}</div></div>${action}</div>${body}`}
async function dashboard(){
 const d=await api('/api/dashboard');
 const k=[
 ['Orders',d.orders,'All active orders'],['Pending',d.pending,'Awaiting action'],['Picking',d.picking,'In warehouse'],['Dispatch',d.dispatch,'Ready to ship'],['Low Stock',d.low_stock,'Need attention'],['Out of Stock',d.out_stock,'Immediate risk'],['Fulfillment',d.fulfillment+'%','This week']
 ];
 let html=`<div class="grid kpis">${k.map(x=>`<div class="card kpi"><div class="label">${x[0]}</div><div class="value">${x[1]}</div><div class="trend">${x[2]}</div></div>`).join('')}</div>
 <div class="grid dashboard-grid">
 <div class="card"><div class="section-head"><h3>Smart Decision Engine</h3><span class="status info">LIVE</span></div>
 ${d.decisions.map(x=>`<div class="decision ${x.level}"><b>${x.title}</b><p>${x.text}</p></div>`).join('')}</div>
 <div class="card"><div class="section-head"><h3>Recent Activity</h3></div>
 ${d.activities.map(a=>`<div class="activity"><i></i><div>${a.message}<small>${new Date(a.created_at).toLocaleString()}</small></div></div>`).join('')}</div></div>
 <div class="grid stat-grid" style="margin-top:18px"><div class="card"><div class="section-head"><h3>Order Flow</h3></div><div class="chart"><canvas id="flow"></canvas></div></div>
 <div class="card"><div class="section-head"><h3>Warehouse Health</h3></div><div class="chart"><canvas id="health"></canvas></div></div></div>`;
 content.innerHTML=layout('Warehouse Control Center','Monitor operations, detect risks and act on recommendations.',html);
 new Chart(document.getElementById('flow'),{type:'bar',data:{labels:['Pending','Allocated','Picking','Packing','QC','Dispatch'],datasets:[{data:[d.pending,3,d.picking,2,1,d.dispatch]}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false}},scales:{y:{beginAtZero:true}}}});
 new Chart(document.getElementById('health'),{type:'doughnut',data:{labels:['Healthy','Low Stock','Out of Stock'],datasets:[{data:[8-d.low_stock-d.out_stock,d.low_stock,d.out_stock]}]},options:{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:'bottom'}}}});
}
async function inventory(){
 const rows=await api('/api/inventory');
 content.innerHTML=layout('Inventory','Real-time stock visibility with automatic replenishment recommendations.',
 `<div class="filters"><button class="filter" onclick="inventory()">All</button><button class="filter" onclick="filterInv('low')">Low stock</button><button class="filter" onclick="filterInv('out')">Out of stock</button></div>
 <div class="card table-card"><div class="table-wrap"><table><thead><tr><th>SKU</th><th>PRODUCT</th><th>LOCATION</th><th>AVAILABLE</th><th>RESERVED</th><th>REORDER LEVEL</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody id="invbody">${rows.map(r=>invRow(r)).join('')}</tbody></table></div></div>`);
 window.inventoryRows=rows;
}
function invRow(r){let st=r.available===0?'Out of Stock':r.available<=r.reorder_level?'Low':'Healthy';return `<tr><td><b>${r.sku}</b></td><td>${r.product}</td><td>${r.location}</td><td><b>${r.available}</b></td><td>${r.reserved}</td><td>${r.reorder_level}</td><td><span class="status ${statusClass(st)}">${st}</span></td><td>${st!=='Healthy'?`<button class="btn secondary" onclick="reorder('${r.sku}')">Recommend Reorder</button>`:'—'}</td></tr>`}
function filterInv(type){let rs=window.inventoryRows.filter(r=>type==='out'?r.available===0:r.available>0&&r.available<=r.reorder_level);document.getElementById('invbody').innerHTML=rs.map(invRow).join('')}
async function reorder(sku){let x=await api('/api/reorder/'+sku,{method:'POST'});showToast(x.message+' '+x.sku+' × '+x.quantity)}
async function orders(){
 const rows=await api('/api/orders');
 content.innerHTML=layout('Order Management','Prioritize, allocate and move orders through fulfillment.',
 `<div class="filters"><button class="filter" onclick="orders()">All orders</button><button class="filter" onclick="filterOrders('Critical')">Critical</button><button class="filter" onclick="filterOrders('High')">High</button><button class="filter" onclick="filterOrders('Pending')">Pending</button></div>
 <div class="grid cards" id="ordercards">${rows.map(orderCard).join('')}</div>`);
 window.orderRows=rows;
}
function orderCard(o){return `<div class="card order-card"><div class="order-top"><span class="order-no">${o.order_no}</span><span class="priority ${priorityClass(o.priority)}">${o.priority}</span></div><div class="muted" style="margin:6px 0 10px">${o.customer} · ${o.required_by}</div>${o.items.map(i=>`<div class="item-line">${i.product} · ${i.quantity} units · <b>${i.allocated} allocated</b></div>`).join('')}<div style="display:flex;justify-content:space-between;align-items:center;margin-top:13px"><b>${money(o.total)}</b><span class="status ${statusClass(o.status)}">${o.status}</span></div><div style="display:flex;gap:7px;margin-top:12px"><button class="btn" onclick="decision('${o.order_no}')">Smart Decision</button><button class="btn secondary" onclick="advance('${o.order_no}','${o.status}')">Advance</button></div></div>`}
function filterOrders(x){let rs=window.orderRows.filter(o=>o.priority===x||o.status===x);document.getElementById('ordercards').innerHTML=rs.map(orderCard).join('')}
async function decision(no){let x=await api('/api/decide/'+no,{method:'POST'});alert('SMART DECISION — '+x.order+'\\n\\n'+x.decisions.join('\\n'))}
const nextStatus={Pending:'Allocated',Allocated:'Picking',Picking:'Packing',Packing:'Quality Check','Quality Check':'Dispatch Ready','Dispatch Ready':'Dispatched',Dispatched:'Dispatched','On Hold':'Pending'};
async function advance(no,status){let n=nextStatus[status]||'Allocated';await api('/api/orders/'+no,{method:'PATCH',body:JSON.stringify({status:n})});showToast(no+' → '+n);orders()}
async function exceptions(){
 const rows=await api('/api/exceptions');
 content.innerHTML=layout('Exceptions & Resolution','Every exception becomes a recommended operational action.',
 `<div class="grid cards">${rows.map(e=>`<div class="card"><div class="order-top"><b>🚨 ${e.type}</b><span class="status ${statusClass(e.severity)}">${e.severity}</span></div><div class="muted" style="margin:8px 0">${e.order_no}</div><p style="font-size:13px;line-height:1.5">${e.description}</p><div class="decision danger"><b>Recommended resolution</b><p>${e.recommendation}</p></div><span class="status ${statusClass(e.status)}">${e.status}</span></div>`).join('')}</div>`);
}
async function picking(){
 const rows=await api('/api/orders'); const active=rows.filter(o=>['Allocated','Picking'].includes(o.status));
 content.innerHTML=layout('Picking Workspace','Optimize routes and complete high-priority picks.',
 `<div class="card" style="margin-bottom:16px"><div class="section-head"><h3>⚡ Batch-pick recommendation</h3><button class="btn green" onclick="showToast('Optimized route generated')">Optimize Route</button></div><p class="muted">4 active orders share Zone B. Suggested route: <b>A → B → C → D</b>. Estimated travel reduction: <b>22%</b>.</p></div>
 <div class="grid cards">${active.map(o=>`<div class="card"><div class="order-top"><b>${o.order_no}</b><span class="priority ${priorityClass(o.priority)}">${o.priority}</span></div>${o.items.map(i=>`<div class="item-line">${i.location} · ${i.product}<br><b>${i.picked}/${i.quantity} picked</b></div>`).join('')}<button class="btn" style="margin-top:12px" onclick="advance('${o.order_no}','${o.status}')">Complete Picking</button></div>`).join('')}</div>`);
}
async function packing(){
 const rows=await api('/api/orders'); const active=rows.filter(o=>['Packing','Quality Check'].includes(o.status));
 content.innerHTML=layout('Packing & Quality Control','Verify every package before dispatch.',
 `<div class="grid cards">${active.map(o=>`<div class="card"><div class="order-top"><b>${o.order_no}</b><span class="status info">${o.status}</span></div><p class="muted">${o.items.length} line items · ${money(o.total)}</p>${o.items.map(i=>`<div class="item-line">✓ ${i.product} · ${i.quantity}</div>`).join('')}<button class="btn green" style="margin-top:12px" onclick="advance('${o.order_no}','${o.status}')">${o.status==='Packing'?'Send to QC':'Pass QC & Dispatch'}</button></div>`).join('')}</div>`);
}
async function dispatch(){
 const rows=await api('/api/orders'); const active=rows.filter(o=>['Dispatch Ready','Dispatched'].includes(o.status));
 content.innerHTML=layout('Dispatch Center','Final fulfillment handoff and shipment tracking.',
 `<div class="kanban">${['Dispatch Ready','Dispatched'].map(s=>`<div class="lane"><h3>${s.toUpperCase()}</h3>${active.filter(o=>o.status===s).map(o=>`<div class="mini"><b>${o.order_no}</b><small>${o.customer}</small><small>${money(o.total)}</small>${s==='Dispatch Ready'?`<button class="btn" style="margin-top:9px;width:100%" onclick="advance('${o.order_no}','${o.status}')">Confirm Dispatch</button>`:'<span class="status healthy" style="margin-top:9px">✓ Shipped</span>'}</div>`).join('')}</div>`).join('')}</div>`);
}
async function analytics(){
 const d=await api('/api/dashboard');
 content.innerHTML=layout('Operational Analytics','Turn warehouse activity into actionable decisions.',
 `<div class="grid stat-grid"><div class="card"><div class="section-head"><h3>Fulfillment Performance</h3></div><div class="chart"><canvas id="a1"></canvas></div></div><div class="card"><div class="section-head"><h3>Bottleneck Detection</h3></div><div class="decision danger"><b>Picking bottleneck</b><p>Zone B is processing 32% slower than baseline. Batch picking is recommended.</p></div><div class="decision"><b>Inventory risk</b><p>SKU-102 and SKU-107 are below reorder levels. Replenishment should be prioritized.</p></div><div class="decision critical"><b>Service risk</b><p>ORD-1001 has a shortage but remains the highest-priority order.</p></div></div></div>`);
 new Chart(document.getElementById('a1'),{type:'line',data:{labels:['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],datasets:[{label:'Fulfillment %',data:[74,79,77,83,81,88,d.fulfillment],tension:.35}]},options:{responsive:true,maintainAspectRatio:false,scales:{y:{min:50,max:100}}}});
}
async function render(page){try{({dashboard,inventory,orders,picking,packing,exceptions,dispatch,analytics}[page]||dashboard)()}catch(e){content.innerHTML='<div class="card"><b>Error loading page</b><p>'+e.message+'</p></div>'}}
document.querySelectorAll('.nav').forEach(b=>b.onclick=()=>{document.querySelectorAll('.nav').forEach(x=>x.classList.remove('active'));b.classList.add('active');render(b.dataset.page)});
document.getElementById('search').addEventListener('input',e=>{let q=e.target.value.toLowerCase();document.querySelectorAll('.order-card').forEach(c=>c.style.display=c.innerText.toLowerCase().includes(q)?'':'none')});
render('dashboard');
