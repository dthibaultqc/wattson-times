const index = JSON.parse(document.getElementById("index-archives").textContent);
const q = document.getElementById("q");
const section = document.getElementById("section");
const cert = document.getElementById("certitude");
const region = document.getElementById("region");
const list = document.getElementById("resultats");
const count = document.getElementById("compte");

function norm(s) {
  return (s || "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}

function render() {
  const query = norm(q.value.trim());
  const rows = index.filter((item) => {
    if (section.value && item.section !== section.value) return false;
    if (cert.value && item.certitude !== cert.value) return false;
    if (region.value && !(item.regions || []).includes(region.value)) return false;
    if (!query) return true;
    return norm(item.recherche).includes(query);
  });
  count.textContent = rows.length + (rows.length > 1 ? " articles" : " article");
  list.innerHTML = rows.map((item) => `
    <article class="hit">
      <p class="hit-meta">${item.dateLibelle} · Édition n° ${item.numero} · ${item.section}</p>
      <p class="stamp ${item.certitude}">${item.certitudeLibelle}</p>
      <h2><a href="${item.url}">${item.titre}</a></h2>
      <p>${item.chapo}</p>
    </article>`).join("") || "<p>Aucun article ne correspond à cette recherche.</p>";
}

[q, section, cert, region].forEach((el) => el.addEventListener("input", render));
render();
