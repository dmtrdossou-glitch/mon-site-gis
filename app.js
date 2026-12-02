/* ========== COUCHES (une entrée par fichier GeoJSON) ==========
   Pour ajouter une couche : copiez le fichier dans le dossier data/
   puis ajoutez un bloc dans cette liste.
   Mettez les polygones en premier, les lignes et points ensuite
   (les dernières couches s'affichent par-dessus).               */
const COUCHES = [
  {
    nom: 'Limites communales',
    fichier: 'data/communes.geojson',
    style: { color: '#b45309', weight: 2, fillColor: '#e0a526', fillOpacity: 0.15 }
    // champNom: 'NOM_COM',   // facultatif : champ contenant le nom (sinon détection automatique)
    // visible: false,        // facultatif : couche décochée au démarrage
  },
  // Exemple pour une couche de points :
  // { nom: 'Écoles', fichier: 'data/ecoles.geojson', style: { color: '#1f3d3a', fillColor: '#1f3d3a' } },
];

const CENTRE = [6.4485, 2.3556];   // [latitude, longitude] avant le chargement
const ZOOM = 9;
const STYLE_DEFAUT = { color: '#2c7fb8', weight: 2, fillColor: '#2c7fb8', fillOpacity: 0.2 };
const STYLE_SURVOL = { weight: 4, fillOpacity: 0.45 };

/* ========== CARTE ET FONDS ========== */
const map = L.map('map').setView(CENTRE, ZOOM);

const plan = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap contributors'
}).addTo(map);

const satellite = L.tileLayer(
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    maxNativeZoom: 18,
    maxZoom: 19,
    attribution: 'Tiles &copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community'
  });

const controle = L.control.layers({ 'Plan': plan, 'Satellite': satellite }).addTo(map);
L.control.scale({ imperial: false }).addTo(map);

/* ========== OUTILS ========== */
const zoneMessage = document.getElementById('message');
function dire(texte, erreur = false) {
  zoneMessage.textContent = texte;
  zoneMessage.className = erreur ? 'erreur' : '';
  zoneMessage.hidden = !texte;
}

function echapper(v) {
  return String(v ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function trouverChampNom(entites, imposé) {
  if (imposé) return imposé;
  const props = entites[0]?.properties || {};
  const cles = Object.keys(props);
  const motif = /^(nom|name|commune|libelle|libellé|lib_com|nom_com|adm\d_?(fr|name))/i;
  return cles.find(k => motif.test(k)) || cles.find(k => typeof props[k] === 'string') || null;
}

/* ========== CRÉATION D'UNE COUCHE ========== */
const parNom = new Map();   // nom -> { calque, couche }

function creerCouche(donnees, def) {
  const entites = donnees.type === 'FeatureCollection' ? donnees.features
                : donnees.type === 'Feature' ? [donnees] : null;
  if (!entites || !entites.length) throw new Error('aucune entité géographique dans le fichier');

  const champ = trouverChampNom(entites, def.champNom);
  const style = { ...STYLE_DEFAUT, ...def.style };
  let couche;

  couche = L.geoJSON({ type: 'FeatureCollection', features: entites }, {
    style: () => style,
    pointToLayer: (f, latlng) => L.circleMarker(latlng, { radius: 6, ...style, fillOpacity: 0.85 }),
    onEachFeature: (f, calque) => {
      const props = f.properties || {};
      const nom = champ ? props[champ] : null;
      if (nom != null) {
        let cle = String(nom);
        if (parNom.has(cle)) cle += ` (${def.nom})`;
        parNom.set(cle, { calque, couche });
      }
      const lignes = Object.entries(props)
        .filter(([k]) => k !== champ)
        .map(([k, v]) => `<tr><th>${echapper(k)}</th><td>${echapper(v)}</td></tr>`)
        .join('');
      calque.bindPopup(
        `<h3 class="popup-titre">${echapper(nom ?? def.nom)}</h3>` +
        (lignes ? `<table class="popup-table">${lignes}</table>` : '')
      );
      calque.on('mouseover', () => calque.setStyle(STYLE_SURVOL));
      calque.on('mouseout', () => couche.resetStyle(calque));
    }
  });

  const b = couche.getBounds();
  if (!b.isValid() || Math.abs(b.getNorth()) > 90 || Math.abs(b.getSouth()) > 90
      || Math.abs(b.getEast()) > 180 || Math.abs(b.getWest()) > 180) {
    throw new Error('coordonnées hors degrés : reprojetez le fichier en EPSG:4326 (WGS 84)');
  }
  return couche;
}

function remplirRecherche() {
  document.getElementById('noms').innerHTML =
    [...parNom.keys()].sort((a, b) => a.localeCompare(b, 'fr'))
      .map(n => `<option value="${echapper(n)}"></option>`).join('');
}

/* ========== CHARGEMENT DES FICHIERS DU PROJET ========== */
Promise.allSettled(COUCHES.map(def =>
  fetch(def.fichier)
    .then(r => {
      if (!r.ok) throw new Error(`fichier introuvable (${r.status}) : ${def.fichier}`);
      return r.json();
    })
    .then(d => creerCouche(d, def))
)).then(resultats => {
  const erreurs = [];
  const emprise = L.latLngBounds([]);

  resultats.forEach((res, i) => {
    const def = COUCHES[i];
    if (res.status === 'fulfilled') {
      if (def.visible !== false) res.value.addTo(map);
      controle.addOverlay(res.value, def.nom);
      emprise.extend(res.value.getBounds());
    } else {
      erreurs.push(`${def.nom} : ${res.reason.message}`);
      console.error(def.nom, res.reason);
    }
  });

  if (emprise.isValid()) map.fitBounds(emprise, { padding: [20, 20] });
  remplirRecherche();

  if (erreurs.length) {
    dire(location.protocol === 'file:'
      ? 'Ouvrez la page avec Live Server (clic droit sur index.html), sinon les fichiers ne peuvent pas être lus.'
      : erreurs.join(' | '), true);
  }
});

/* ========== CHARGEMENT MANUEL D'UN FICHIER (test rapide) ========== */
let couchePerso = null;

document.getElementById('fichier').addEventListener('change', e => {
  const f = e.target.files[0];
  if (!f) return;
  const lecteur = new FileReader();
  lecteur.onload = () => {
    try {
      const nouvelle = creerCouche(JSON.parse(lecteur.result),
        { nom: 'Fichier chargé', style: { color: '#c2410c', fillColor: '#c2410c' } });
      if (couchePerso) { map.removeLayer(couchePerso); controle.removeLayer(couchePerso); }
      for (const [k, v] of [...parNom]) if (v.couche === couchePerso) parNom.delete(k);
      couchePerso = nouvelle.addTo(map);
      controle.addOverlay(couchePerso, 'Fichier chargé');
      map.fitBounds(couchePerso.getBounds(), { padding: [20, 20] });
      remplirRecherche();
      dire(`« ${f.name} » affiché.`);
      setTimeout(() => dire(''), 3500);
    } catch (err) {
      dire(`Fichier non affiché : ${err.message}`, true);
    }
  };
  lecteur.readAsText(f);
  e.target.value = '';
});

/* ========== RECHERCHE ========== */
document.getElementById('recherche').addEventListener('change', e => {
  const trouve = parNom.get(e.target.value);
  if (!trouve) return;
  const { calque } = trouve;
  if (calque.getBounds) map.fitBounds(calque.getBounds(), { padding: [40, 40] });
  else map.setView(calque.getLatLng(), 16);
  calque.openPopup();
});
