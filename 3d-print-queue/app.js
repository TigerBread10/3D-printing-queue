// === MAKER CONFIG ===
var MAKER_CONFIG = {
  brandName: 'Maker Studio',
  phoneNumber: '61400000000',
  meetupSpot: 'School Library / Maker Space at Lunch',
  adminPin: '1234'
};

// === STATE ===
var state = {
  model: null, fileName: '', baseVolume: 42, baseDims: {x:100,y:100,z:100},
  scale: 1, color: 0xFF5A1F, material: 'pla', infill: 30, quality: 0.20,
  qty: 1, priority: 'normal', sampleName: 'Fidget Dragon',
  prices: JSON.parse(localStorage.getItem('makerPrices') || '{"pla":0.06,"petg":0.09,"tpu":0.12}')
};
var scene, camera, renderer, mesh, isWireframe = false, autoRotate = true;

// === THREE.JS VIEWPORT ===
function init3D() {
  var canvas = document.getElementById('previewCanvas');
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x151921);
  camera = new THREE.PerspectiveCamera(50, canvas.clientWidth / canvas.clientHeight, 0.1, 1000);
  camera.position.set(3, 3, 3);
  camera.lookAt(0, 0, 0);
  renderer = new THREE.WebGLRenderer({canvas: canvas, antialias: true});
  renderer.setSize(canvas.clientWidth, canvas.clientHeight);
  renderer.setPixelRatio(window.devicePixelRatio);
  var dl = new THREE.DirectionalLight(0xffffff, 0.8);
  dl.position.set(5, 5, 5);
  scene.add(dl);
  scene.add(new THREE.AmbientLight(0x404040));
  scene.add(new THREE.GridHelper(10, 10, 0x262C3A, 0x262C3A));
  addDefaultMesh();
  animate3D();
}
function animate3D() {
  requestAnimationFrame(animate3D);
  if (mesh && autoRotate) mesh.rotation.y += 0.008;
  renderer.render(scene, camera);
}
function addDefaultMesh() {
  if (mesh) scene.remove(mesh);
  var geo = new THREE.TorusKnotGeometry(1, 0.35, 100, 16);
  var mat = new THREE.MeshPhongMaterial({color: state.color, wireframe: isWireframe});
  mesh = new THREE.Mesh(geo, mat);
  mesh.scale.set(0.5, 0.5, 0.5);
  scene.add(mesh);
  autoRotate = true;
}

// === STL BINARY PARSER ===
function parseSTL(buffer) {
  var view = new DataView(buffer), numTris = view.getUint32(80, true), offset = 84;
  var mins = [1/0, 1/0, 1/0], maxs = [-1/0, -1/0, -1/0], vol = 0;
  for (var i = 0; i < numTris; i++) {
    var v = [];
    for (var j = 0; j < 12; j++) { v.push(view.getFloat32(offset, true)); offset += 4; }
    offset += 2;
    var attrs = view.getUint16(offset, true); offset += 2;
    for (var vi = 0; vi < 9; vi += 3) {
      for (var d = 0; d < 3; d++) {
        mins[d] = Math.min(mins[d], v[vi + d]);
        maxs[d] = Math.max(maxs[d], v[vi + d]);
      }
    }
    var cx = (v[0]+v[3]+v[6])/3, cy = (v[1]+v[4]+v[7])/3, cz = (v[2]+v[5]+v[8])/3;
    var v1x=v[3]-v[0], v1y=v[4]-v[1], v1z=v[5]-v[2];
    var v2x=v[6]-v[0], v2y=v[7]-v[1], v2z=v[8]-v[2];
    vol += (cx*(v1y*v2z-v1z*v2y) + cy*(v1z*v2x-v1x*v2z) + cz*(v1x*v2y-v1y*v2x)) / 6;
  }
  return {dims: {x: maxs[0]-mins[0], y: maxs[1]-mins[1], z: maxs[2]-mins[2]}, volume: Math.abs(vol)/1000, count: numTris};
}
function handleFile(file) {
  var reader = new FileReader();
  reader.onload = function(e) {
    var r = parseSTL(e.target.result);
    state.baseVolume = r.volume; state.baseDims = r.dims;
    state.fileName = file.name; state.sampleName = file.name.replace('.stl',''); state.model = r;
    showToast('Parsed ' + file.name + ': ' + r.count + ' tris, ' + r.volume.toFixed(1) + 'cm3');
    updatePriceDisplay();
  };
  reader.readAsArrayBuffer(file);
}

// === COLOR SWATCHES ===
var COLORS = [0xFF5A1F,0x00E5FF,0xFFFFFF,0x111111,0xFF0000,0x00AA00,0xAAAA00,0x0000FF,0xFF00FF,0xFF8800];
function renderSwatches() {
  var el = document.getElementById('swatches'); el.innerHTML = '';
  COLORS.forEach(function(c) {
    var s = document.createElement('div');
    s.className = 'sw' + (c === state.color ? ' active' : '');
    s.style.background = '#' + c.toString(16).padStart(6, '0');
    s.onclick = function() { state.color = c; if(mesh) mesh.material.color.setHex(c); renderSwatches(); };
    el.appendChild(s);
  });
}

// === PRICE CALCULATOR ===
function calcPrice() {
  var vol = state.baseVolume * Math.pow(state.scale, 3);
  var weight = vol * (state.infill / 100) * 1.24 * state.qty;
  var rate = state.prices[state.material] || 0.06;
  var matCost = weight * rate, setupFee = 2.00;
  var timeHrs = weight * 0.04 * (state.quality === 0.12 ? 2.5 : state.quality === 0.28 ? 0.7 : 1);
  var total = (matCost + setupFee);
  if (state.priority === 'urgent') total *= 1.5;
  total *= state.qty;
  return {weight: Math.round(weight), time: Math.max(0.1, timeHrs).toFixed(1), matCost: matCost.toFixed(2), total: total.toFixed(2)};
}
function updatePriceDisplay() {
  var p = calcPrice();
  document.getElementById('pWeight').textContent = p.weight + ' g';
  document.getElementById('pTime').textContent = p.time + ' hrs';
  document.getElementById('pMat').textContent = '$' + p.matCost;
  document.getElementById('pTotal').textContent = '$' + p.total;
}

// === CART (localStorage) ===
function getCart() { return JSON.parse(localStorage.getItem('printCart') || '[]'); }
function setCart(c) { localStorage.setItem('printCart', JSON.stringify(c)); updateCartBadge(); }
function updateCartBadge() { document.getElementById('cartCount').textContent = getCart().length; }
function addToCart() {
  var p = calcPrice();
  var item = {id: Date.now(), name: state.sampleName, file: state.fileName, material: state.material,
    color: '#' + state.color.toString(16).padStart(6,'0'), infill: state.infill, scale: state.scale*100,
    qty: state.qty, priority: state.priority, weight: p.weight, time: p.time, total: parseFloat(p.total)};
  var cart = getCart(); cart.push(item); setCart(cart);
  showToast('Added ' + state.sampleName + ' to order!');
}

// === CATALOG ===
var CATALOG = [
  {name:'Fidget Dragon',cat:'fidget',icon:'\uD83E\uDD85',price:42,desc:'Articulated dragon'},
  {name:'Phone Stand',cat:'tech',icon:'\uD83D\uDCF1',price:25,desc:'Adjustable phone stand'},
  {name:'Locker Hook',cat:'school',icon:'\uD83D\uDCCB',price:8,desc:'Heavy-duty bag hook'},
  {name:'Name Keychain',cat:'keychain',icon:'\uD83D\uDD11',price:12,desc:'Custom name tag'},
  {name:'Cable Organizer',cat:'tech',icon:'\uD83D\uDD0C',price:6,desc:'Desktop cable clips'},
  {name:'Desk Plant Pot',cat:'fidget',icon:'\uD83C\uDF31',price:15,desc:'Geometric planter'},
  {name:'Pencil Grip',cat:'school',icon:'\u270F\uFE0F',price:4,desc:'Ergonomic grip'},
  {name:'Headphone Stand',cat:'tech',icon:'\uD83C\uDFA7',price:18,desc:'Desktop holder'}
];
function renderCatalog(filter) {
  var grid = document.getElementById('catGrid');
  var filtered = filter === 'all' ? CATALOG : CATALOG.filter(function(i){return i.cat === filter;});
  grid.innerHTML = '';
  filtered.forEach(function(item) {
    var d = document.createElement('div'); d.className = 'cat-item';
    d.innerHTML = '<div class="ic">' + item.icon + '</div><div class="cn">' + item.name + '</div>' +
      '<div class="cp">$' + item.price.toFixed(2) + '</div><div class="cd">' + item.desc + '</div>' +
      '<div class="ib"><button onclick="loadCatalogItem(\'' + item.name + '\',\'' + item.price + '\')">Load in Calculator</button>' +
      '<button onclick="quickAdd(\'' + item.name + '\',\'' + item.price + '\')">Quick Add</button></div>';
    grid.appendChild(d);
  });
}
function loadCatalogItem(name, price) {
  state.sampleName = name; state.baseVolume = parseFloat(price) / 1.0;
  document.getElementById('quote').scrollIntoView({behavior:'smooth'});
  showToast('Loaded ' + name);
}
function quickAdd(name, price) {
  var cart = getCart();
  cart.push({id:Date.now(),name:name,file:'',material:'pla',color:'#FF5A1F',infill:30,scale:100,qty:1,priority:'normal',weight:Math.round(parseFloat(price)*3),time:parseFloat(price).toFixed(1),total:parseFloat(price)});
  setCart(cart); showToast(name + ' added to order!');
}

// === ORDER DRAWER ===
function openDrawer() {
  document.getElementById('drawerOverlay').classList.add('open');
  document.getElementById('orderDrawer').classList.add('open');
  renderCartList(); updateMessagePreview();
}
function closeDrawer() {
  document.getElementById('drawerOverlay').classList.remove('open');
  document.getElementById('orderDrawer').classList.remove('open');
}
function esc(s) { var d = document.createElement('div'); d.textContent = s; return d.innerHTML; }
function renderCartList() {
  var list = document.getElementById('cartList'), cart = getCart();
  if (cart.length === 0) { list.innerHTML = '<div class="ce">Your order is empty</div>'; return; }
  list.innerHTML = '';
  cart.forEach(function(item, idx) {
    var d = document.createElement('div'); d.className = 'cart-it';
    var fi = item.file ? '<br><span class="ci-meta">' + esc(item.file) + '</span>' : '';
    d.innerHTML = '<div class="ci-info"><div class="ci-name">' + esc(item.name) + fi +
      '<br><span class="ci-meta">' + item.material + ' | ' + item.infill + '% | ' + item.scale + '% | Qty ' + item.qty + '</span></div></div>' +
      '<div class="ci-price">$' + item.total.toFixed(2) + '</div>' +
      '<button class="ci-rm" onclick="removeFromCart(' + idx + ')">&times;</button>';
    list.appendChild(d);
  });
}
function removeFromCart(idx) { var cart = getCart(); cart.splice(idx,1); setCart(cart); renderCartList(); updateMessagePreview(); }
function updateMessagePreview() {
  var cart = getCart(), name = document.getElementById('sName').value || 'Student',
    cls = document.getElementById('sClass').value || 'N/A', contact = document.getElementById('sContact').value || 'N/A',
    meetup = document.getElementById('sMeetup').value, note = document.getElementById('sNote').value,
    total = cart.reduce(function(s,i){return s + i.total;}, 0),
    id = 'SCH-' + Math.floor(100 + Math.random() * 900), lines = [];
  lines.push('=== PRINT TICKET ===', 'Order: ' + id, 'Name: ' + name, 'Class: ' + cls,
    'Contact: ' + contact, 'Meetup: ' + meetup, '-------------------');
  cart.forEach(function(item) {
    lines.push('- ' + item.name + ' (' + item.material + ', ' + item.infill + '%, ' + item.scale + '% scale)');
    lines.push('  Qty: ' + item.qty + ' | Time: ' + item.time + 'h | $' + item.total.toFixed(2));
  });
  lines.push('-------------------', 'TOTAL: $' + total.toFixed(2) + ' AUD');
  if (note) lines.push('Note: ' + note);
  lines.push('===================');
  document.getElementById('msgPreview').textContent = lines.join('\n');
  window._orderMsg = lines.join('\n'); window._orderId = id;
}
function sendOrder() {
  var cart = getCart();
  if (cart.length === 0) { showToast('Add items first!'); return; }
  var name = document.getElementById('sName').value.trim();
  if (!name) { showToast('Enter your name!'); return; }
  var order = {id: window._orderId, name: name, class: document.getElementById('sClass').value,
    contact: document.getElementById('sContact').value, meetup: document.getElementById('sMeetup').value,
    note: document.getElementById('sNote').value, items: cart,
    total: cart.reduce(function(s,i){return s+i.total;},0), status: 'queued', date: new Date().toISOString()};
  var orders = JSON.parse(localStorage.getItem('schoolOrders') || '[]');
  orders.push(order); localStorage.setItem('schoolOrders', JSON.stringify(orders));
  showToast('Order saved! Select SMS or WhatsApp to send.');
}

// === TRACK PRINT ===
function showTrack(id) {
  var orders = JSON.parse(localStorage.getItem('schoolOrders') || '[]');
  var order = orders.find(function(o){return o.id === id.toUpperCase();}), res = document.getElementById('trackResult');
  if (!order) { res.innerHTML = '<p style="color:var(--muted)">No order found for ' + esc(id) + '</p>'; return; }
  var sc = 'sq';
  if (order.status === 'slicing') sc = 'sl';
  if (order.status === 'printing') sc = 'spr';
  if (order.status === 'ready') sc = 'srd';
  var itemsHtml = order.items.map(function(i){return esc(i.name) + ' x' + i.qty + ' (' + i.material + ')';}).join('<br>');
  res.innerHTML = '<div class="oc"><div class="oh"><span class="oi">' + esc(order.id) + '</span><span class="sbd ' + sc + '">' + order.status + '</span></div>' +
    '<div class="od">Name: ' + esc(order.name) + '<br>Class: ' + esc(order.class) + '<br>Meetup: ' + esc(order.meetup) +
    '<br><br>Items:<br>' + itemsHtml + '<br><br>Total: $' + order.total.toFixed(2) + ' AUD<br>Date: ' + new Date(order.date).toLocaleDateString('en-AU') + '</div></div>';
}

// === ADMIN ===
function checkPin() {
  var inputs = document.querySelectorAll('#pinArea input'), pin = '';
  inputs.forEach(function(inp){pin += inp.value;});
  if (pin === MAKER_CONFIG.adminPin) {
    document.getElementById('pinArea').style.display = 'none';
    document.getElementById('adminPanel').classList.add('v');
    renderAdminOrders(); loadRates();
  } else { showToast('Incorrect PIN'); inputs.forEach(function(inp){inp.value='';}); }
}
function renderAdminOrders() {
  var orders = JSON.parse(localStorage.getItem('schoolOrders') || '[]'), el = document.getElementById('adminOrders');
  if (orders.length === 0) { el.innerHTML = '<p style="color:var(--muted)">No orders yet</p>'; return; }
  el.innerHTML = '';
  orders.forEach(function(o, idx) {
    var d = document.createElement('div'); d.className = 'ar';
    d.innerHTML = '<label>' + esc(o.id) + ' - ' + esc(o.name) + '</label><select onchange="updateStatus(' + idx + ',this.value)">' +
      '<option value="queued"' + (o.status==='queued'?' selected':'') + '>Queued</option>' +
      '<option value="slicing"' + (o.status==='slicing'?' selected':'') + '>Slicing</option>' +
      '<option value="printing"' + (o.status==='printing'?' selected':'') + '>Printing</option>' +
      '<option value="ready"' + (o.status==='ready'?' selected':'') + '>Ready</option></select>';
    el.appendChild(d);
  });
}
function updateStatus(idx, status) {
  var orders = JSON.parse(localStorage.getItem('schoolOrders') || '[]');
  if (orders[idx]) { orders[idx].status = status; localStorage.setItem('schoolOrders', JSON.stringify(orders)); }
}
function loadRates() {
  var p = JSON.parse(localStorage.getItem('makerPrices') || 'null');
  if (p) { document.getElementById('ratePla').value = p.pla; document.getElementById('ratePetg').value = p.petg; document.getElementById('rateTpu').value = p.tpu; }
}
function saveRates() {
  state.prices = {pla: parseFloat(document.getElementById('ratePla').value)||0.06, petg: parseFloat(document.getElementById('ratePetg').value)||0.09, tpu: parseFloat(document.getElementById('rateTpu').value)||0.12};
  localStorage.setItem('makerPrices', JSON.stringify(state.prices));
  showToast('Rates saved!');
}

// === CAD PREVIEW ===
function drawCADPreview(){var c=document.getElementById('cadCanvas'),ctx=c.getContext('2d');
  ctx.fillStyle = '#0B0D11'; ctx.fillRect(0,0,400,400);
  ctx.strokeStyle = '#262C3A'; ctx.lineWidth = 1;
  for (var i = 0; i < 400; i += 20) {
    ctx.beginPath(); ctx.moveTo(i,0); ctx.lineTo(i,400); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0,i); ctx.lineTo(400,i); ctx.stroke();
  }
  ctx.fillStyle = '#00E5FF'; ctx.font = '16px Segoe UI'; ctx.textAlign = 'center';
  ctx.fillText('Design Preview', 200, 200);
}

// === TOAST ===
function showToast(msg){var t=document.getElementById('toast');t.textContent=msg;t.classList.add('show');setTimeout(function(){t.classList.remove('show');},2500);}

// === INIT ===
function init(){if(typeof THREE!=='undefined'){init3D();renderSwatches();}updatePriceDisplay();renderCatalog('all');drawCADPreview();updateCartBadge();updateMessagePreview();loadRates();}

// === EVENTS ===
document.addEventListener('DOMContentLoaded', function() {
  var dz=document.getElementById('dropZone'),fi=document.getElementById('fileInput');
  dz.onclick=function(){fi.click();};dz.ondragover=function(e){e.preventDefault();dz.classList.add('dragover');};dz.ondragleave=function(){dz.classList.remove('dragover');};dz.ondrop=function(e){e.preventDefault();dz.classList.remove('dragover');if(e.dataTransfer.files[0])handleFile(e.dataTransfer.files[0]);};fi.onchange=function(){if(fi.files[0])handleFile(fi.files[0]);};
  document.getElementById('wireBtn').onclick = function(){isWireframe=!isWireframe;if(mesh)mesh.material.wireframe=isWireframe;document.getElementById('wireBtn').textContent=isWireframe?'&#9637; Solid':'&#9638; Wireframe';};
  document.getElementById('resetBtn').onclick = function(){if(mesh){mesh.scale.set(0.5,0.5,0.5);mesh.rotation.set(0,0,0);}state.scale=1;document.getElementById('scaleSlider').value=100;document.getElementById('scaleVal').textContent='100%';updatePriceDisplay();};
  document.getElementById('scaleSlider').oninput = function(){state.scale=this.value/100;document.getElementById('scaleVal').textContent=this.value+'%';updatePriceDisplay();};
  document.getElementById('infillSlider').oninput = function(){state.infill=parseInt(this.value);document.getElementById('infillVal').textContent=this.value+'%';updatePriceDisplay();};
  document.getElementById('qtySlider').oninput = function(){state.qty=parseInt(this.value);document.getElementById('qtyVal').textContent=this.value;updatePriceDisplay();};
  document.getElementById('material').onchange = function(){state.material=this.value;updatePriceDisplay();};
  document.getElementById('quality').onchange = function(){state.quality=parseFloat(this.value);updatePriceDisplay();};
  document.getElementById('priority').onchange = function(){state.priority=this.value;updatePriceDisplay();};
  document.querySelectorAll('[data-sample]').forEach(function(btn){
    btn.onclick = function(){
      var s = this.dataset.sample, samples = {
        dragon:{name:'Fidget Dragon',vol:42,dims:{x:120,y:80,z:100}},
        phone:{name:'Phone Stand',vol:30,dims:{x:100,y:150,z:80}},
        hook:{name:'Locker Hook',vol:18,dims:{x:60,y:100,z:40}},
        keychain:{name:'Name Keychain',vol:10,dims:{x:50,y:30,z:5}}
      };
      state.sampleName=samples[s].name;state.baseVolume=samples[s].vol;state.baseDims=samples[s].dims;state.model=samples[s];state.fileName='sample_'+s+'.stl';updatePriceDisplay();showToast('Loaded '+state.sampleName);
    };
  });
  document.getElementById('addToCart').onclick = addToCart;
  document.getElementById('cartBtn').onclick = openDrawer;
  document.getElementById('closeDrawer').onclick = closeDrawer;
  document.getElementById('drawerOverlay').onclick = closeDrawer;
  document.getElementById('cadDrop').onclick = function(){document.getElementById('cadFileInput').click();};
  document.getElementById('cadFileInput').onchange = function(){if(this.files[0]){var r=new FileReader();r.onload=function(e){var img=document.createElement('img');img.src=e.target.result;img.style.maxWidth='100%';img.style.borderRadius='8px';document.getElementById('cadPreview').innerHTML='';document.getElementById('cadPreview').appendChild(img);};r.readAsDataURL(this.files[0]);}};
  document.getElementById('addCADBtn').onclick = function(){var complex=parseInt(document.getElementById('cadComplex').value),opt=document.getElementById('cadComplex').options[document.getElementById('cadComplex').selectedIndex].text,cart=getCart();cart.push({id:Date.now(),name:'CAD: '+opt,file:'',material:'pla',color:'#00E5FF',infill:30,scale:100,qty:1,priority:'normal',weight:complex*3,time:(complex/2).toFixed(1),total:complex});setCart(cart);showToast('Design request added!');};
  document.getElementById('smsBtn').onclick = function(){var msg=window._orderMsg||'';if(!msg){showToast('Fill in order details first');return;}sendOrder();window.open('sms:'+MAKER_CONFIG.phoneNumber+'?body='+encodeURIComponent(msg),'_blank');};
  document.getElementById('waBtn').onclick = function(){var msg=window._orderMsg||'';if(!msg){showToast('Fill in order details first');return;}sendOrder();window.open('https://wa.me/'+MAKER_CONFIG.phoneNumber+'?text='+encodeURIComponent(msg),'_blank');};
  document.getElementById('copyBtn').onclick = function(){var msg=window._orderMsg||'';if(!msg){showToast('Fill in order details first');return;}sendOrder();navigator.clipboard.writeText(msg).then(function(){showToast('Order copied to clipboard!');});};
  ['sName','sClass','sContact','sNote'].forEach(function(id){document.getElementById(id).oninput=updateMessagePreview;});
  document.getElementById('sMeetup').onchange = updateMessagePreview;
  document.getElementById('trackBtn').onclick = function(){showTrack(document.getElementById('trackId').value);};
  document.getElementById('closeTrack').onclick = function(){document.getElementById('trackModal').classList.remove('open');};
  document.getElementById('trackModal').onclick = function(e){if(e.target===this)this.classList.remove('open');};
  document.getElementById('adminBtn').onclick = function(){document.getElementById('adminModal').classList.add('open');};
  document.getElementById('closeAdmin').onclick = function(){document.getElementById('adminModal').classList.remove('open');};
  document.getElementById('adminModal').onclick = function(e){if(e.target===this)this.classList.remove('open');};
  document.querySelectorAll('#pinArea input').forEach(function(inp){inp.oninput=function(){var inputs=document.querySelectorAll('#pinArea input'),pin='';inputs.forEach(function(i){pin+=i.value;});if(pin.length===4)checkPin();if(inp.nextElementSibling)inp.nextElementSibling.focus();};});
  document.getElementById('saveRates').onclick = saveRates;
  document.querySelectorAll('#catFilters button').forEach(function(btn){btn.onclick=function(){document.querySelectorAll('#catFilters button').forEach(function(b){b.classList.remove('active');});this.classList.add('active');renderCatalog(this.dataset.cat);};});
  var lastX=0,lastY=0,isDragging=false,canvas=document.getElementById('previewCanvas');
  if(canvas){
    canvas.addEventListener('mousedown',function(e){isDragging=true;lastX=e.clientX;lastY=e.clientY;});
    window.addEventListener('mouseup',function(){isDragging=false;});
    canvas.addEventListener('mousemove',function(e){if(!isDragging||!mesh)return;mesh.rotation.y+=(e.clientX-lastX)*0.01;mesh.rotation.x+=(e.clientY-lastY)*0.01;lastX=e.clientX;lastY=e.clientY;});
    canvas.addEventListener('wheel',function(e){e.preventDefault();var s=mesh.scale.x+(e.deltaY>0?-0.05:0.05);s=Math.max(0.1,Math.min(3,s));mesh.scale.set(s,s,s);});
  }
});