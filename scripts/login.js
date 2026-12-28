// Login page: load the saved nsec and hidden relay into the inputs and save new ones.
document.addEventListener("DOMContentLoaded", () => {
  const form = document.getElementById("login-form");
  const input = document.getElementById("nsec-input");
  const nrvInput = document.getElementById("nrv-input");
  const showToggle = document.getElementById("show-nsec");
  const message = document.getElementById("login-message");

  input.value = getSavedNsec() || "";
  nrvInput.value = getSavedNrv() || "";

  showToggle.addEventListener("change", () => {
    input.type = showToggle.checked ? "text" : "password";
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const nsec = input.value.trim();
    const nrv = nrvInput.value.trim();
    try {
      nsecToNpub(nsec); // validate
    } catch (e) {
      showMessage("Please enter a valid nsec (starts with \"nsec1\").", true);
      return;
    }
    if (nrv) {
      try {
        decodeNrv(nrv); // validate
      } catch (e) {
        showMessage("Please enter a valid hidden relay address (starts with \"nrv1\") or leave it empty.", true);
        return;
      }
    }
    localStorage.setItem(NSEC_STORAGE_KEY, nsec);
    if (nrv) localStorage.setItem(NRV_STORAGE_KEY, nrv);
    else localStorage.removeItem(NRV_STORAGE_KEY);
    showMessage("Saved.", false);
    renderNpubLabel();
  });

  function showMessage(text, isError) {
    message.textContent = text;
    message.classList.toggle("error", isError);
  }
});
