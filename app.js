const map = L.map('map').setView([6.4485, 2.3556], 12);
 
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; OpenStreetMap contributors'
}).addTo(map);
 
fetch('data/points.geojson')
  .then(r => r.json())
  .then(data => {
    L.geoJSON(data, {
      onEachFeature: (f, layer) => layer.bindPopup(f.properties.nom)
    }).addTo(map);
  });
