const map = L.map('map').setView([6.4485, 2.3556], 12);

// Fond 1 : plan OpenStreetMap
const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap contributors'
}).addTo(map);

// Fond 2 : image satellite Esri
const satellite = L.tileLayer(
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
    maxNativeZoom: 18,
    maxZoom: 19,
    attribution: 'Tiles &copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community'
  }
);

// Sélecteur de fonds (en haut à droite)
L.control.layers({
  'Plan': osm,
  'Satellite': satellite
}).addTo(map);
fetch('data/points.geojson')
  .then(r => r.json())
  .then(data => {
    const couche = L.geoJSON(data, {
      onEachFeature: (f, layer) => {
        layer.bindPopup(`<b>${f.properties.nom}</b><br>${f.properties.type}`);
      }
    }).addTo(map);
    map.fitBounds(couche.getBounds(), { padding: [30, 30] });
  });
