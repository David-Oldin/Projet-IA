// --- Références DOM ---
const form = document.getElementById('enqueteForm');
const tableBody = document.querySelector('#tableEnquetes tbody');
const modal = document.getElementById('modal');
const detailContent = document.getElementById('detail-content');
const closeModal = document.getElementById('closeModal');

// --- Événements au chargement ---
document.addEventListener('DOMContentLoaded', loadEnquetes);

// --- Fermeture de la modale ---
closeModal.onclick = () => modal.classList.remove('open');
window.onclick = (event) => {
  if (event.target === modal) modal.classList.remove('open');
};

// --- Envoi du formulaire ---
form.addEventListener('submit', async (e) => {
  e.preventDefault();

  const data = {
    typeCrime: document.getElementById('typeCrime').value,
    lieuCrime: document.getElementById('lieuCrime').value,
    dateCrime: document.getElementById('dateCrime').value,
    preuves: Array.from(document.querySelectorAll('.preuve:checked')).map(cb => cb.value),
    victime: {
      nom: document.getElementById('nomVictime').value,
      age: parseInt(document.getElementById('ageVictime').value),
      sexe: document.getElementById('sexeVictime').value
    },
    suspect: {
      nom: document.getElementById('nomSuspect').value,
      age: parseInt(document.getElementById('ageSuspect').value),
      sexe: document.getElementById('sexeSuspect').value,
      distanceLieu: parseInt(document.getElementById('distanceSuspect').value),
      alibi: document.getElementById('alibiSuspect').value,
      antecedents: document.getElementById('antecedents').value,
      arme: document.getElementById('arme').value,
      mobile: document.getElementById('mobile').value,
      lienVictime: document.getElementById('lienVictime').value,
      presence: document.getElementById('presence').value,
      blessures: document.getElementById('blessures').value,
      fuite: document.getElementById('fuite').value,
      historique: document.getElementById('historiqueSuspect').value
    },
    statut: "en cours"
  };

  try {
    const res = await fetch('http://localhost:8081/api/data', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });

    const result = await res.json();
    console.log('✅ Enquête enregistrée:', result);

    loadEnquetes();
    form.reset();
    alert(`Enquête enregistrée ! ID: ${result.id || 'inconnu'}`);
  } catch (err) {
    console.error('❌ Échec d’envoi:', err);
    alert(`Échec de l’envoi : ${err.message}`);
  }
});

// --- Charger la liste des enquêtes ---
async function loadEnquetes() {
  try {
    const res = await fetch('http://localhost:8081/api/list');
    const list = await res.json();

    tableBody.innerHTML = '';
    if (!Array.isArray(list) || list.length === 0) {
      tableBody.innerHTML = '<tr><td colspan="8">Aucune enquête enregistrée</td></tr>';
      return;
    }

    // Parcourir chaque enquête
    for (const item of list) {
      const { id, data } = item;

      let verdict = "Non analysé";
      let score = 0;
      let bgColor = "transparent";
      let textColor = "var(--muted)";

      // Appel asynchrone à l'analyse
      try {
        const resAnalyse = await fetch(`http://localhost:8081/api/analyse/${id}`);
        if (resAnalyse.ok) {
          const analy = await resAnalyse.json();
          score = analy.pourcentage || 0;

          if (score >= 80) {
            verdict = "Coupable";
            bgColor = "#fee2e2";
            textColor = "#ef4444";
          } else if (score >= 50) {
            verdict = "Suspect";
            bgColor = "#fff7ed";
            textColor = "#f97316";
          } else if (score >= 20) {
            verdict = "Possible";
            bgColor = "#fef9c3";
            textColor = "#eab308";
          } else {
            verdict = "Innocent";
            bgColor = "#dcfce7";
            textColor = "#22c55e";
          }
        }
      } catch (err) {
        console.warn(`Analyse non disponible pour l'enquête ${id}`);
      }

      const tr = document.createElement('tr');

      tr.innerHTML = `
        <td>${id}</td>
        <td>${data?.typeCrime || 'Inconnu'}</td>
        <td>${data?.dateCrime || 'Inconnu'}</td>
        <td>${data?.lieuCrime || 'Inconnu'}</td>
        <td>${data?.suspect?.nom || 'Non renseigné'}</td>
        <td>${data?.victime?.nom || 'Inconnu'}</td>
        <td>
          <div class="mini-score-bar" title="${score}% de culpabilité">
            <div class="mini-bar" style="width: ${score}%"></div>
          </div>
        </td>
        <td>
          <span class="verdict-badge" style="background: ${bgColor}; color: ${textColor};">
            ${verdict}
          </span>
        </td>
        <td>
          <button class="ghost" onclick="detailEnquete(${id})">🔍 Détails</button>
        </td>
      `;

      tableBody.appendChild(tr);
    }
  } catch (err) {
    console.error('❌ Échec chargement:', err);
    tableBody.innerHTML = `
      <tr><td colspan="9" style="color: red;">Impossible de charger les enquêtes</td></tr>
    `;
  }
}

// --- Détail d'une enquête + analyse ---
async function detailEnquete(id) {
  try {
    const res = await fetch(`http://localhost:8081/api/detail/${id}`);
    const data = await res.json();

    if (data.error) {
      detailContent.innerHTML = `<p style="color: red;">${data.error}</p>`;
    } else {
      const e = data.data;
      const statusText = e.statut || "en cours";

      let verdictHTML = `<p><strong>Statut :</strong> ${statusText}</p>`;

      // Ajouter l'analyse si disponible
      try {
        const resAnalyse = await fetch(`http://localhost:8081/api/analyse/${id}`);
        if (resAnalyse.ok) {
          const analy = await resAnalyse.json();
          verdictHTML = `
            <div class="evaluation-box">
              <div class="eval-header">
                <span class="icon">📊</span>
                <h4>Évaluation du suspect</h4>
              </div>
              <div class="score-bar">
                <div class="bar" style="width: ${analy.pourcentage}%; background: ${getColor(analy.pourcentage)};"></div>
              </div>
              <p><strong>Score :</strong> ${analy.pourcentage}%</p>
              <p><strong>Verdict :</strong> <span style="color: ${getColor(analy.pourcentage)}; font-weight: bold;">${analy.conclusion}</span></p>
            </div>
          `;
        }
      } catch (err) {
        console.warn("Analyse non disponible");
      }

      detailContent.innerHTML = `
        <h3>Enquête #${id}</h3>
        <p><strong>Type :</strong> ${e.typeCrime || ''}</p>
        <p><strong>Date :</strong> ${e.dateCrime || ''}</p>
        <p><strong>Lieu :</strong> ${e.lieuCrime || ''}</p>

        <h4>👤 Victime</h4>
        <p><strong>Nom :</strong> ${e.victime?.nom || ''}</p>
        <p><strong>Âge :</strong> ${e.victime?.age || ''}</p>
        <p><strong>Sexe :</strong> ${e.victime?.sexe || ''}</p>

        <h4>🕵️‍♂️ Suspect</h4>
        <p><strong>Nom :</strong> ${e.suspect?.nom || ''}</p>
        <p><strong>Alibi :</strong> ${e.suspect?.alibi || ''}</p>
        <p><strong>Mobile :</strong> ${e.suspect?.mobile || ''}</p>
        <p><strong>Lien avec victime :</strong> ${e.suspect?.lienVictime || ''}</p>

        ${verdictHTML}
      `;
    }

    modal.classList.add('open');
  } catch (err) {
    console.error('❌ Détail échoué:', err);
    detailContent.innerHTML = `<p style="color: red;">Erreur de chargement : ${err.message}</p>`;
    modal.classList.add('open');
  }
}

// --- Analyser la culpabilité (à partir du formulaire) ---
async function analyserCulpabilite() {
  const suspect = document.getElementById('nomSuspect').value;
  if (!suspect) {
    alert("⚠️ Veuillez saisir le nom du suspect.");
    return;
  }

  const formData = {
    typeCrime: document.getElementById("typeCrime").value,
    lieuCrime: document.getElementById("lieuCrime").value,
    dateCrime: document.getElementById("dateCrime").value,
    preuves: Array.from(document.querySelectorAll(".preuve:checked")).map(el => el.value),
    suspect: {
      nom: document.getElementById("nomSuspect").value,
      age: parseInt(document.getElementById("ageSuspect").value),
      sexe: document.getElementById("sexeSuspect").value,
      distance: parseInt(document.getElementById("distanceSuspect").value),
      alibi: document.getElementById("alibiSuspect").value,
      antecedents: document.getElementById("antecedents").value,
      arme: document.getElementById("arme").value,
      mobile: document.getElementById("mobile").value,
      lienVictime: document.getElementById("lienVictime").value,
      presence: document.getElementById("presence").value,
      blessures: document.getElementById("blessures").value,
      fuite: document.getElementById("fuite").value,
      historique: document.getElementById("historiqueSuspect").value
    },
    victime: {
      nom: document.getElementById("nomVictime").value,
      age: parseInt(document.getElementById("ageVictime").value),
      sexe: document.getElementById("sexeVictime").value
    }
  };

  try {
    const res = await fetch('http://localhost:8081/api/analyser', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(formData)
    });

    const data = await res.json();
    afficherResultatModal(data);
  } catch (err) {
    console.warn("⚠️ API échouée, simulation…");
    const simulated = simulatePrologResult(formData);
    afficherResultatModal(simulated);
  }
}

// --- Simulation Prolog (si serveur down) ---
function simulatePrologResult(formData) {
  const { suspect, preuves } = formData;
  let score = 0;

  if (suspect.mobile !== "autre") score += 20;
  if (preuves.length > 0) score += Math.min(preuves.length * 5, 15);
  if (suspect.presence === "oui") score += 25;
  if (suspect.blessures === "oui") score += 15;
  if (suspect.arme === "oui") score += 15;
  if (suspect.fuite === "oui") score += 10;
  if (suspect.antecedents === "oui") score += 10;
  if (suspect.alibi.trim() === "") score += 0; else score -= 40;

  score = Math.max(0, Math.min(100, score));

  let conclusion, niveau;
  if (score >= 80) { conclusion = "coupable"; niveau = "élevé"; }
  else if (score >= 50) { conclusion = "suspect sérieux"; niveau = "moyen"; }
  else if (score >= 20) { conclusion = "possible suspect"; niveau = "faible"; }
  else { conclusion = "peu probable"; niveau = "très faible"; }

  return {
    suspect: suspect.nom,
    conclusion,
    niveau,
    pourcentage: score,
    details: {
      mobile: suspect.mobile !== "autre" ? "oui" : "non",
      preuves,
      presence: suspect.presence,
      blessures: suspect.blessures,
      arme: suspect.arme,
      fuite: suspect.fuite,
      alibi_solide: suspect.alibi.trim() !== "" ? "oui" : "non"
    }
  };
}

// --- Afficher résultat dans la modale ---
function afficherResultatModal(data) {
  const color = getColor(data.pourcentage);

  const content = `
    <h3>🔍 Analyse de culpabilité</h3>
    <div class="log">
      <p><strong>Suspect :</strong> ${data.suspect}</p>
      <p><strong>Conclusion :</strong> 
         <span style="color: ${color}; font-weight: bold; text-transform: uppercase;">
           ${data.conclusion}
         </span>
      </p>
      <p><strong>Niveau de risque :</strong> ${data.niveau}</p>
    </div>

    <div class="evaluation-box">
      <div class="eval-header">
        <span class="icon">📊</span>
        <h4>Résultat de l'analyse</h4>
      </div>

      <div class="score-bar">
        <div class="bar" style="width: ${data.pourcentage}%; background: ${color};"></div>
      </div>
      <p><strong>Score de culpabilité :</strong> <span>${data.pourcentage}%</span></p>

      <ul>
        <li><strong>Mobile :</strong> ${data.details.mobile}</li>
        <li><strong>Présence :</strong> ${data.details.presence}</li>
        <li><strong>Blessures :</strong> ${data.details.blessures}</li>
        <li><strong>Arme :</strong> ${data.details.arme}</li>
        <li><strong>Fuite :</strong> ${data.details.fuite}</li>
        <li><strong>Alibi solide :</strong> ${data.details.alibi_solide}</li>
        <li><strong>Preuves :</strong> ${data.details.preuves.join(', ') || 'aucune'}</li>
      </ul>
    </div>
  `;

  detailContent.innerHTML = content;
  modal.classList.add('open');
}

// --- Utilitaire : couleur selon score ---
function getColor(pourcentage) {
  if (pourcentage >= 80) return "#ef4444";
  if (pourcentage >= 50) return "#f59e0b";
  if (pourcentage >= 20) return "#3b82f6";
  return "#22c55e";
}