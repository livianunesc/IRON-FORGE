import * as THREE from 'three';
import { createSurfaceTextures } from './materials.js';
import { prepareLogo } from './logo-upload.js';
import { cutoutPlate, raisedLogo, validateLogoMask } from './logo-rendering.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const $ = s => document.querySelector(s);
const models = {plate:{name:'Anilha',interest:'Anilhas',code:'AN',caption:'ANILHA / FERRO FUNDIDO'},dumbbell:{name:'Dumbbell',interest:'Dumbbells',code:'DB',caption:'DUMBBELL / PESOS LIVRES'},halter:{name:'Halter',interest:'Halteres',code:'HL',caption:'HALTER / PESOS LIVRES'},bar:{name:'Barra W',interest:'Barras em W',code:'BW',caption:'BARRA W / AÇO'},rack:{name:'Suporte',interest:'Suportes',code:'SP',caption:'SUPORTE / ESTRUTURA METÁLICA'}};
const finishes={iron:'Ferro natural',black:'Preto forge',graphite:'Grafite'};
const backingColors = {
  red: { name: 'Vermelho', hex: 0xe80023 },
  orange: { name: 'Laranja', hex: 0xf25a16 },
  yellow: { name: 'Amarelo', hex: 0xffc800 },
  green: { name: 'Verde', hex: 0x009f38 },
  blue: { name: 'Azul', hex: 0x0047e8 },
  violet: { name: 'Violeta', hex: 0x7900da },
};
const hasEndPlate = modelName => modelName === 'dumbbell' || modelName === 'halter';
const state={model:'plate',finish:'iron',weight:'20',engraving:'',surface:'cast',relief:65,logo:null,backing:'red'};
let updateModel=()=>{}, renderer, scene, camera, rig, spin, material, polished, texture, env, model;
const surfaces={cast:'Fundido',blast:'Jateado',brushed:'Escovado'};
let surfaceTextures, knurled, macro=false, targetOrientation=null;
let zoom=1,targetZoom=1,turn=0,velocity={x:0,y:0},resetting=false,lightMode=false;
let lastInteraction=performance.now();
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const stage=$('#forge-stage'), canvas=$('#forge-canvas');
const logoControls = $('#forge-logo-controls');
const logoInput = $('#config-logo');
const logoStatus = $('#config-logo-status');
const logoPreview = $('#config-logo-preview');
const logoDownload = $('#config-logo-download');
const logoRemove = $('#config-logo-remove');
const logoView = $('#config-logo-view');
const quoteButton = $('#config-quote');
let uploadVersion = 0;
let logoLoading = false;
let selected = '';
let selectedLogo = null;

function createLogoAttachment(name, mask) {
  const context = logoPreview.getContext('2d');
  logoPreview.width = mask.width;
  logoPreview.height = mask.height;
  context.drawImage(mask, 0, 0);
  const image = context.getImageData(0, 0, mask.width, mask.height);
  for (let i = 0; i < image.data.length; i += 4) {
    image.data[i + 3] = 255 - image.data[i + 1];
    image.data[i] = image.data[i + 1] = image.data[i + 2] = 0;
  }
  context.putImageData(image, 0, 0);
  const stem = name.replace(/\.png$/i, '').replace(/[^a-z0-9_-]+/gi, '-').slice(0, 70);
  return {
    name: `${stem || 'logo'}-preparada.png`,
    url: logoPreview.toDataURL('image/png'),
  };
}

function renderLogoControls() {
  const supportsLogo = state.model !== 'bar';
  logoControls.hidden = !supportsLogo;
  $('#config-logo-colors').hidden = state.model === 'plate';
  const treatments = {
    plate: 'A logo substitui o símbolo Iron Forge. A logo e o peso ficam em relevo baixo no próprio metal.',
    dumbbell: 'A logo e o peso em kg são recortados na mesma placa. A base plástica aparece pelos recortes.',
    halter: 'A logo e o peso em kg são recortados na mesma placa. A base plástica aparece pelos recortes.',
    rack: 'A placa metálica cobre a base plástica. A cor escolhida aparece pelo recorte da logo.',
  };
  $('#config-logo-hint').textContent = treatments[state.model] ?? '';
  logoPreview.hidden = logoDownload.hidden = logoRemove.hidden = logoView.hidden = !state.logo;
  quoteButton.disabled = supportsLogo && logoLoading;
}

function clearLogo() {
  uploadVersion++;
  logoLoading = false;
  state.logo = null;
  logoInput.value = '';
  logoStatus.textContent = '';
  logoDownload.removeAttribute('href');
  logoPreview.getContext('2d').clearRect(0, 0, logoPreview.width, logoPreview.height);
}

logoInput.addEventListener('change', async () => {
  const file = logoInput.files[0];
  if (!file) return;
  const version = ++uploadVersion;
  logoLoading = true;
  logoStatus.textContent = 'Preparando a logo…';
  renderLogoControls();
  try {
    const { name, mask } = await prepareLogo(file);
    if (version !== uploadVersion) return;
    validateLogoMask(mask);
    const attachment = createLogoAttachment(name, mask);
    state.logo = { mask, attachment };
    logoDownload.href = attachment.url;
    logoDownload.download = attachment.name;
    logoStatus.textContent = 'Logo preparada na área de 4 × 4 cm.';
    refresh();
    if (state.model !== 'bar') showView('front');
  } catch (error) {
    if (version !== uploadVersion) return;
    logoInput.value = '';
    const message = error instanceof Error ? error.message : 'Não foi possível preparar a logo.';
    logoStatus.textContent = state.logo ? `${message} A logo anterior foi mantida.` : message;
  } finally {
    if (version === uploadVersion) {
      logoLoading = false;
      renderLogoControls();
    }
  }
});

logoRemove.addEventListener('click', () => {
  clearLogo();
  refresh();
  logoStatus.textContent = 'Logo removida.';
  logoInput.focus();
});

logoView.addEventListener('click', () => {
  showView('front');
  stage.scrollIntoView({ block: 'center', behavior: reduced ? 'instant' : 'smooth' });
  stage.focus({ preventScroll: true });
});

for (const option of logoControls.querySelectorAll('[name="logo-color"]')) {
  option.addEventListener('change', () => {
    state.backing = option.value;
    refresh();
  });
}

function logoDetails() {
  if (state.model === 'bar' || (state.model === 'rack' && !state.logo)) return '';
  const logo = state.logo
    ? ` · Logo: ${state.logo.attachment.name} · Área de 4 × 4 cm (referência)`
    : '';
  const treatment = state.model === 'plate'
    ? 'Relevo baixo sem cor na logo e no peso'
    : `Placa recortada sobre base plástica · Fundo: ${backingColors[state.backing].name}`;
  return `${logo} · ${treatment}`;
}

export function configurationSummary() {
  const weight = state.model === 'rack' ? '3 níveis' : state.model === 'bar' ? '1,20 m (referência)' : `${state.weight} kg`;
  const engraving = state.engraving ? ` · Gravação: ${state.engraving}` : '';
  return `${models[state.model].name} · ${weight} · ${finishes[state.finish]} · Textura: ${surfaces[state.surface]} · Relevo: ${state.relief}%${engraving}${logoDetails()}`;
}

export function selectedConfiguration() {
  return selected;
}

export function selectedConfigurationLogo() {
  return selectedLogo;
}
function refresh(rebuild=true){
 const data=models[state.model];$('#config-name').textContent=data.name+' personalizad'+(state.model==='plate'||state.model==='bar'?'a':'o');$('#model-caption').textContent=data.caption;$('#model-code').textContent=`IF / ${data.code}-${state.model==='rack'?'003':state.model==='bar'?'120':state.weight.padStart(3,'0')}`;
 const fixed=state.model==='rack'||state.model==='bar';$('#config-weight').disabled=fixed;$('#weight-note').textContent=state.model==='rack'?'Referência visual: estrutura com 3 níveis.':state.model==='bar'?'Referência visual: comprimento de 1,20 m.':'Variação visual ilustrativa, não dimensional.';
 $('#config-summary').textContent=configurationSummary();$('#engraving-count').textContent=state.engraving.length;
 document.querySelectorAll('[data-finish]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.finish===state.finish)));
 document.querySelectorAll('[data-model]').forEach(b=>{const active=b.dataset.model===state.model;b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1;});
 document.querySelectorAll('[data-surface]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.surface===state.surface)));
 $('#relief-value').textContent=state.relief+'%';
 const descriptions={cast:'textura de fundição com relevo orgânico e bordas usinadas.',blast:'superfície fosca com grão fino e uniforme.',brushed:'acabamento acetinado com linhas direcionais.'};
 $('#material-description').textContent=finishes[state.finish]+' · '+descriptions[state.surface];
 $('#config-status').textContent='';
 renderLogoControls();
 if(rebuild) updateModel();
}
function interact(){lastInteraction=performance.now();resetting=false;targetOrientation=null;document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed','false'));}
function home(){macro=false;$('#inspect-texture').setAttribute('aria-pressed','false');targetOrientation=null;document.querySelectorAll('[data-view]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.view==='angle')));targetZoom=1;resetting=true;turn=0;velocity={x:0,y:0};lastInteraction=performance.now();}
const tabs=[...document.querySelectorAll('[data-model]')];tabs.forEach((b,i)=>{b.addEventListener('click',()=>{state.model=b.dataset.model;refresh();home();});b.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;tabs[next].click();tabs[next].focus();});});
document.querySelectorAll('[data-finish]').forEach(b=>b.addEventListener('click',()=>{state.finish=b.dataset.finish;refresh();}));
document.querySelectorAll('[data-surface]').forEach(b=>b.addEventListener('click',()=>{state.surface=b.dataset.surface;refresh();}));
$('#config-relief').addEventListener('input',e=>{state.relief=Number(e.target.value);refresh(false);if(material)applySurface();});
$('#inspect-texture').addEventListener('click',()=>{macro=!macro;targetZoom=macro?2.25:1;$('#inspect-texture').setAttribute('aria-pressed',String(macro));lastInteraction=performance.now();velocity={x:0,y:0};turn=0;});
function showView(view) {
  home();
  resetting = false;
  const endPlate = hasEndPlate(state.model);
  const front = endPlate ? -Math.PI / 2 : 0;
  const yaw = view === 'front' ? front : view === 'back' ? front + Math.PI : endPlate ? -.82 : -.55;
  if (endPlate && view !== 'angle') targetZoom = state.model === 'halter' ? 1.5 : 1.4;
  targetOrientation = new THREE.Quaternion().setFromEuler(new THREE.Euler(.10, yaw, 0, 'YXZ'));
  document.querySelectorAll('[data-view]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.view === view));
  });
}
document.querySelectorAll('[data-view]').forEach(button => {
  button.addEventListener('click', () => showView(button.dataset.view));
});
$('#config-weight').addEventListener('change',e=>{state.weight=e.target.value;refresh();});
$('#config-engraving').addEventListener('input',e=>{state.engraving=e.target.value.trim();refresh();});
$('#config-reset').addEventListener('click', () => {
  clearLogo();
  Object.assign(state, {model:'plate',finish:'iron',weight:'20',engraving:'',surface:'cast',relief:65,backing:'red'});
  logoControls.querySelector('[name="logo-color"][value="red"]').checked = true;
  $('#config-relief').value = '65';
  $('#config-weight').value = '20';
  $('#config-engraving').value = '';
  selected = '';
  selectedLogo = null;
  refresh();
  home();
});

quoteButton.addEventListener('click', () => {
  selected = configurationSummary();
  selectedLogo = state.model !== 'bar' ? state.logo?.attachment ?? null : null;
  $('#interest').value = models[state.model].interest;
  $('#config-status').textContent = 'Projeto adicionado ao resumo do orçamento.';
  $('#orcamento').scrollIntoView({behavior:reduced?'instant':'smooth'});
  $('#name').focus({preventScroll:true});
});
document.querySelectorAll('[data-turn]').forEach(b=>b.addEventListener('click',()=>{interact();turn+=Number(b.dataset.turn)*Math.PI/2;}));
function expand(){const open=$('.forge-workbench').classList.toggle('forge-expanded');$('[data-action="expand"]').setAttribute('aria-pressed',String(open));document.body.classList.toggle('forge-is-expanded',open);}
document.querySelectorAll('[data-action]').forEach(b=>b.addEventListener('click',()=>{interact();switch(b.dataset.action){case'zoom-in':targetZoom=Math.min(2.5,targetZoom*1.25);break;case'zoom-out':targetZoom=Math.max(.65,targetZoom/1.25);break;case'reset':home();break;case'light':lightMode=!lightMode;b.setAttribute('aria-pressed',String(lightMode));break;case'expand':expand();break;}}));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('.forge-workbench').classList.contains('forge-expanded'))expand();});
// Locally generated geometry: no remote models, decoders, or external runtime assets.
function capsule(cx,cy,length,width,angle){const path=new THREE.Path();const r=width/2,d=(length-width)/2;const pts=[];for(let i=0;i<=24;i++){const t=-Math.PI/2+i*Math.PI/24;pts.push([d+Math.cos(t)*r,Math.sin(t)*r]);}for(let i=0;i<=24;i++){const t=Math.PI/2+i*Math.PI/24;pts.push([-d+Math.cos(t)*r,Math.sin(t)*r]);}pts.forEach(([x,y],i)=>{const a=cx+x*Math.cos(angle)-y*Math.sin(angle),b=cy+x*Math.sin(angle)+y*Math.cos(angle);if(!i)path.moveTo(a,b);else path.lineTo(a,b);});path.closePath();return path;}
function mesh(geo,mat=material){return new THREE.Mesh(geo,mat);}
function cylinder(radius,depth,mat=material){const m=mesh(new THREE.CylinderGeometry(radius,radius,depth,64),mat);m.rotation.x=Math.PI/2;return m;}
function ring(outer,inner,depth,mat=polished){const s=new THREE.Shape();s.absarc(0,0,outer,0,Math.PI*2,false);const hole=new THREE.Path();hole.absarc(0,0,inner,0,Math.PI*2,true);s.holes.push(hole);const m=mesh(new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:true,bevelSegments:3,steps:1,bevelSize:.014,bevelThickness:.014,curveSegments:64}),mat);m.position.z=-depth/2;return m;}
function markMask(draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#000';
  draw(context);
  return canvas;
}

const brandMask = markMask(context => {
  context.translate(51, 14);
  context.scale(4.1, 4.1);
  context.fill(new Path2D('M10 8h28L15 91 6 105 0 91 24 24zM45 8h55L87 25H58l-8 21h30L68 62H44L34 88l11-3-29 25z'));
});
const weightMasks = new Map();

function weightMask(weight) {
  if (!weightMasks.has(weight)) {
    weightMasks.set(weight, markMask(context => {
      const numberFont = '900 176px Arial, sans-serif';
      const unitFont = '900 120px Arial, sans-serif';
      const gap = 18;
      context.font = numberFont;
      const numbers = context.measureText(weight);
      const baseline = 256 + (numbers.actualBoundingBoxAscent - numbers.actualBoundingBoxDescent) / 2;
      context.font = unitFont;
      const unitWidth = context.measureText('KG').width;
      const start = (512 - numbers.width - gap - unitWidth) / 2;
      context.fillText('KG', start + numbers.width + gap, baseline);
      context.font = numberFont;
      context.fillText(weight, start, baseline);
    }));
  }
  return weightMasks.get(weight);
}

function engravingMask(text) {
  return markMask(context => {
    context.font = '700 120px Arial, sans-serif';
    context.textBaseline = 'middle';
    context.textAlign = 'center';
    context.fillText(text, 256, 256, 440);
  });
}

function labelPlane(text, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = state.finish === 'black' ? '#b8b4ac' : '#292929';
  ctx.shadowColor = '#ffffff90';
  ctx.shadowOffsetY = 2;
  ctx.shadowBlur = 1;
  ctx.font = `600 ${text.length > 12 ? 70 : text.length > 5 ? 100 : 290}px Arial`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 512, 260, 950);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({
    map, transparent: true, roughness: .46, metalness: .65,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1,
  }));
}

function buildPlate(){const g=new THREE.Group();const s=new THREE.Shape();s.absarc(0,0,1.8,0,Math.PI*2,false);const hub=new THREE.Path();hub.absarc(0,0,.26,0,Math.PI*2,true);s.holes.push(hub);for(let i=0;i<4;i++){const a=Math.PI/2*i;s.holes.push(capsule(Math.cos(a)*1.32,Math.sin(a)*1.32,1.08,.30,a+Math.PI/2));}
 const body=mesh(new THREE.ExtrudeGeometry(s,{depth:.22,bevelEnabled:true,bevelSize:.035,bevelThickness:.035,bevelSegments:3,curveSegments:96}));body.position.z=-.11;g.add(body);
 for(const z of [-.14,.14]){const rim=mesh(new THREE.TorusGeometry(1.75,.055,12,128),polished);rim.position.z=z;g.add(rim);const lip=mesh(new THREE.TorusGeometry(1.64,.017,8,128),polished);lip.position.z=z;g.add(lip);const h=ring(.43,.26,.045);h.position.z=z;g.add(h);}

 const reliefMetal = material.clone();
 // Smooth raised faces read against the rough casting without a printed color.
 reliefMetal.map = null;
 reliefMetal.normalMap = null;
 reliefMetal.roughnessMap = null;
 reliefMetal.color.multiplyScalar(.34);
 reliefMetal.roughness *= .60;
 const markingSize = .60;
 const logo = raisedLogo(state.logo?.mask ?? brandMask, markingSize, reliefMetal);
 logo.position.set(0, .76, .142);
 g.add(logo);
 const weight = raisedLogo(weightMask(state.weight), markingSize, reliefMetal);
 weight.position.set(0, -.76, .142);
 g.add(weight);
 if (state.engraving) {
   const engraving = raisedLogo(engravingMask(state.engraving), .96, reliefMetal);
   engraving.position.set(0, -1.01, .142);
   g.add(engraving);
 }
 return g;
}
function barBetween(a,b,r=.065,mat=polished){const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),dir=end.clone().sub(start);const m=mesh(new THREE.CylinderGeometry(r,r,dir.length(),24),mat);m.position.copy(start.add(end).multiplyScalar(.5));m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir.normalize());return m;}
function buildDumbbell(compact=false){
 const g=new THREE.Group(),headRadius=compact?.64:.76,headDepth=compact?.46:.64,headCenter=compact?.88:1.02;
 // Round machined heads with beveled shoulders and inset branded end faces.
 const profile=[new THREE.Vector2(0,-headDepth/2),new THREE.Vector2(headRadius-.07,-headDepth/2),new THREE.Vector2(headRadius,-headDepth/2+.07),new THREE.Vector2(headRadius,headDepth/2-.07),new THREE.Vector2(headRadius-.07,headDepth/2),new THREE.Vector2(0,headDepth/2)];
 g.add(barBetween([-headCenter,0,0],[headCenter,0,0],.108,polished));
 const grip=mesh(new THREE.CylinderGeometry(.124,.124,.96,48),knurled);grip.rotation.z=Math.PI/2;g.add(grip);
 for(const sign of [-1,1]){
  const head=mesh(new THREE.LatheGeometry(profile,96));head.rotation.z=Math.PI/2;head.position.x=sign*headCenter;g.add(head);
  const outer=headCenter+headDepth/2;
  const collar=mesh(new THREE.TorusGeometry(headRadius-.095,.022,12,96),polished);collar.rotation.y=Math.PI/2;collar.position.x=sign*(outer+.008);g.add(collar);
  const cap=mesh(new THREE.CylinderGeometry(headRadius-.13,headRadius-.13,.012,96));cap.rotation.z=Math.PI/2;cap.position.x=sign*(outer+.006);g.add(cap);
  const face=new THREE.Group();face.position.x=sign*(outer+.022);face.rotation.y=sign*Math.PI/2;
  const faceRadius = headRadius - .135;
  face.add(cutoutPlate(state.logo?.mask ?? brandMask, {
    size: compact ? .66 : .80,
    weightMask: weightMask(state.weight),
    weightSize: compact ? .28 : .34,
    weightOffsetY: compact ? -.355 : -.422,
    color: backingColors[state.backing].hex,
    radius: faceRadius,
    metal: polished,
    faceMaterial: material,
  }));
  if (state.engraving) {
    const engraving = labelPlane(state.engraving, compact ? .36 : .48, .075);
    engraving.position.set(0, compact ? -.425 : -.502, faceRadius * .10 + .006);
    face.add(engraving);
  }
  g.add(face);
  const neck=barBetween([sign*.48,0,0],[sign*.59,0,0],.16,polished);g.add(neck);
 }
 return g;
}
function buildBar(){const g=new THREE.Group();const points=[[-2.4,0,0],[-1.35,0,0],[-.90,.30,0],[-.45,-.10,0],[0,.14,0],[.45,-.10,0],[.90,.30,0],[1.35,0,0],[2.4,0,0]];for(let i=1;i<points.length;i++)g.add(barBetween(points[i-1],points[i],i===1||i===points.length-1?.105:.055,i===1||i===points.length-1?polished:material));for(const sign of [-1,1]){const collar=barBetween([sign*1.34,-.01,0],[sign*1.45,-.01,0],.17,material);g.add(collar);}if(state.engraving){const t=labelPlane(state.engraving,1,.25);t.position.set(0,.6,.1);g.add(t);}return g;}
function buildRack() {
  const g = new THREE.Group();
  function box(w, h, d, x, y, z) {
    const part = mesh(new THREE.BoxGeometry(w, h, d));
    part.position.set(x, y, z);
    g.add(part);
  }
  for (const sign of [-1, 1]) {
    box(.14, 2.3, .18, sign * 1.5, 0, 0);
    box(.24, .12, 1.25, sign * 1.5, -1.15, .15);
    for (const y of [-.8, 0, .8]) box(.15, .10, .75, sign * 1.5, y, .2);
  }
  for (const y of [-.8, 0, .8]) {
    box(3.2, .1, .7, 0, y, .2);
    box(3.2, .16, .06, 0, y + .08, .56);
  }

  if (state.logo) {
    const plate = cutoutPlate(state.logo.mask, {
      width: .92,
      height: .64,
      size: .52,
      color: backingColors[state.backing].hex,
      metal: polished,
    });
    plate.position.set(0, .84, .593);
    g.add(plate);
    if (state.engraving) {
      const label = labelPlane(state.engraving, .93, .15);
      label.position.set(1, .88, .594);
      g.add(label);
    }
  } else {
    const label = labelPlane(state.engraving || 'IRON FORGE', 1.4, .3);
    label.position.set(0, .9, .6);
    g.add(label);
  }
  return g;
}

function disposeGroup(group) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();
  const surfaceMaps = Object.values(surfaceTextures).map(surface => surface.map);
  group.traverse(part => {
    if (part.geometry) geometries.add(part.geometry);
    if (part.material && ![material, polished, knurled].includes(part.material)) {
      materials.add(part.material);
      if (part.material.map && !surfaceMaps.includes(part.material.map)) textures.add(part.material.map);
      if (part.material.alphaMap) textures.add(part.material.alphaMap);
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const texture of textures) texture.dispose();
  for (const owned of materials) owned.dispose();
}
function applySurface(){
 const maps=surfaceTextures[state.surface];material.map=maps.map;material.normalMap=maps.normalMap;material.roughnessMap=maps.roughnessMap;
 material.normalScale.setScalar(state.relief/65);material.color.set(state.finish==='iron'?0xadadad:state.finish==='black'?0x303030:0x666666);
 material.metalness=state.finish==='black'?.48:.86;material.roughness=(state.surface==='cast'?.82:state.surface==='blast'?.98:.52)+(state.finish==='black'?.12:0);material.needsUpdate=true;
}
function init(){
 try{
 renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true,preserveDrawingBuffer:true});renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=.95;
 scene=new THREE.Scene();camera=new THREE.PerspectiveCamera(32,1,.1,100);camera.position.set(0,0,8.5);
 const pmrem=new THREE.PMREMGenerator(renderer),room=new RoomEnvironment();env=pmrem.fromScene(room,.04).texture;scene.environment=env;scene.environmentIntensity=.9;room.dispose();pmrem.dispose();
 const key=new THREE.DirectionalLight(0xfff1df,2.5);key.position.set(3,4,5);scene.add(key);const rim=new THREE.DirectionalLight(0xe5e9ee,1.5);rim.position.set(-4,2,-2);scene.add(rim);const front=new THREE.DirectionalLight(0xffffff,.7);front.position.set(-2,-1,4);scene.add(front);
 surfaceTextures={cast:createSurfaceTextures('cast'),blast:createSurfaceTextures('blast'),brushed:createSurfaceTextures('brushed')};
 material=new THREE.MeshStandardMaterial({color:0xaaaaaa,metalness:.86,roughness:.65});
 polished=new THREE.MeshStandardMaterial({color:0xc6c6c6,metalness:.98,roughness:.28,normalMap:surfaceTextures.brushed.normalMap,normalScale:new THREE.Vector2(.12,.12)});
 const knurlCanvas=document.createElement('canvas');knurlCanvas.width=knurlCanvas.height=256;const kctx=knurlCanvas.getContext('2d');kctx.fillStyle='#999';kctx.fillRect(0,0,256,256);kctx.lineWidth=3;for(let x=-256;x<512;x+=18){kctx.strokeStyle='#ddd';kctx.beginPath();kctx.moveTo(x,0);kctx.lineTo(x+256,256);kctx.stroke();kctx.strokeStyle='#444';kctx.beginPath();kctx.moveTo(x,256);kctx.lineTo(x+256,0);kctx.stroke();}const kt=new THREE.CanvasTexture(knurlCanvas);kt.wrapS=kt.wrapT=THREE.RepeatWrapping;kt.repeat.set(4,2);
 knurled=new THREE.MeshStandardMaterial({color:0xb0b0b0,metalness:.95,roughness:.46,bumpMap:kt,bumpScale:.075});
 rig=new THREE.Group();spin=new THREE.Group();rig.add(spin);scene.add(rig);const homeQ=new THREE.Quaternion().setFromEuler(new THREE.Euler(.10,-.38,.02,'YXZ'));spin.quaternion.copy(homeQ);
 updateModel=()=>{if(model){spin.remove(model);disposeGroup(model);}applySurface();polished.color.set(state.finish==='black'?0x8a8a8a:0xc6c6c6);model=state.model==='plate'?buildPlate():state.model==='bar'?buildBar():state.model==='rack'?buildRack():buildDumbbell(state.model==='halter');const scale=['plate','dumbbell','halter'].includes(state.model)?.85+.15*Number(state.weight)/20:1;model.scale.setScalar(scale);spin.add(model);homeQ.setFromEuler(new THREE.Euler(.10,['dumbbell','halter'].includes(state.model)?-.82:-.38,.02,'YXZ'));};updateModel();$('#forge-loading').hidden=true;
 let width=0,height=0;const resize=()=>{width=stage.clientWidth;height=stage.clientHeight;renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();};new ResizeObserver(resize).observe(stage);resize();
 let visible=true;new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;}).observe(stage);
 const pointers=new Map();let pinch=0;const rotate=(x,y)=>{const q=new THREE.Quaternion().setFromEuler(new THREE.Euler(y,x,0,'YXZ'));spin.quaternion.premultiply(q);};
 stage.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;interact();stage.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});velocity={x:0,y:0};stage.classList.add('dragging');});
 stage.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;interact();const old=pointers.get(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pointers.size===2){const [a,b]=[...pointers.values()];const d=Math.hypot(a.x-b.x,a.y-b.y);if(pinch)targetZoom=THREE.MathUtils.clamp(targetZoom*d/pinch,.65,2.5);pinch=d;}else{const dx=(e.clientX-old.x)*.007,dy=(e.clientY-old.y)*.007;rotate(dx,dy);velocity={x:dx,y:dy};}});
 const release=e=>{pointers.delete(e.pointerId);pinch=0;if(!pointers.size)stage.classList.remove('dragging');};stage.addEventListener('pointerup',release);stage.addEventListener('pointercancel',release);stage.addEventListener('lostpointercapture',release);
 stage.addEventListener('wheel',e=>{if(e.target.closest('button'))return;e.preventDefault();interact();targetZoom=THREE.MathUtils.clamp(targetZoom*Math.exp(-e.deltaY*.0016),.65,2.5);},{passive:false});stage.addEventListener('dblclick',e=>{if(!e.target.closest('button'))home();});
 stage.addEventListener('keydown',e=>{if(e.target!==stage)return;const keys=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','0'];if(!keys.includes(e.key))return;e.preventDefault();interact();if(e.key==='0')home();else if(['+','='].includes(e.key))targetZoom=Math.min(2.5,targetZoom*1.2);else if(e.key==='-')targetZoom=Math.max(.65,targetZoom/1.2);else rotate(e.key==='ArrowLeft'?-.18:e.key==='ArrowRight'?.18:0,e.key==='ArrowUp'?-.18:e.key==='ArrowDown'?.18:0);});
 let previous=performance.now();function frame(now){requestAnimationFrame(frame);const dt=Math.min((now-previous)/1000,.05);previous=now;if(!visible||!width||!height)return;const rate=1-Math.exp(-dt*7);zoom+=(targetZoom-zoom)*rate;const distance=(camera.aspect<1?10.6:8.3)/zoom;camera.position.z=distance;scene.environmentIntensity=THREE.MathUtils.lerp(scene.environmentIntensity,lightMode?1.35:.9,rate);key.intensity=THREE.MathUtils.lerp(key.intensity,lightMode?4:2.5,rate);rig.position.x=THREE.MathUtils.lerp(rig.position.x,macro&&state.model==='plate'?.55:0,rate);rig.position.y=THREE.MathUtils.lerp(rig.position.y,macro&&state.model==='plate'?.4:0,rate);if(targetOrientation){spin.quaternion.slerp(targetOrientation,reduced?1:rate);}else if(resetting){spin.quaternion.slerp(homeQ,rate);if(spin.quaternion.angleTo(homeQ)<.001)resetting=false;}else if(turn){const amount=reduced?turn:turn*(1-Math.exp(-dt*4.2));rotate(amount,0);turn-=amount;if(Math.abs(turn)<.0001)turn=0;}else if(!pointers.size&&!reduced){rotate(velocity.x,velocity.y);const decay=Math.exp(-dt*5);velocity.x*=decay;velocity.y*=decay;}
 if(!reduced){const idle=now-lastInteraction>2400;rig.rotation.y=THREE.MathUtils.lerp(rig.rotation.y,idle?Math.sin(now*.00035)*.06:0,rate);}renderer.render(scene,camera);}
 requestAnimationFrame(frame);
 }catch(error){console.warn('3D indisponível:',error.message);$('#forge-loading').hidden=true;$('#forge-fallback').hidden=false;canvas.hidden=true;document.querySelectorAll('.forge-rail button,[data-turn],[data-view],#inspect-texture').forEach(b=>b.disabled=true);}
}
refresh(false);new IntersectionObserver((entries,observer)=>{if(entries[0].isIntersecting){observer.disconnect();init();}},{rootMargin:'400px'}).observe(stage);
