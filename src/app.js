const App = {
    web3: null,
    contract: null,
    account: null,
    contractAddr: "0x36BD1A996feC8Fa70c81732A41793394457DdA2d", // ← UPDATE after redeploy

    // ─────────────────────────────────────────────
    // INIT: connect MetaMask + load contract
    // ─────────────────────────────────────────────
    init: async () => {
        const statusEl = document.getElementById('status-bar');

        if (!window.ethereum) {
            statusEl.innerText = "● MetaMask not found — please install it";
            statusEl.className = "status-offline";
            return;
        }

        try {
            App.web3 = new Web3(window.ethereum);

            // Request wallet connection
            const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
            App.account = accounts[0];

            // Load ABI
            const response = await fetch('SupplyChain.json');
            const data = await response.json();
            App.contract = new App.web3.eth.Contract(data.abi, App.contractAddr);

            // Show connected state + detect role
            await App.updateStatus();

            // ── Listen for account switches ──
            window.ethereum.on('accountsChanged', async (accounts) => {
                App.account = accounts[0];
                await App.updateStatus();
            });

        } catch (err) {
            console.error(err);
            statusEl.innerText = "● Connection failed — check MetaMask";
            statusEl.className = "status-offline";
        }
    },

    // ─────────────────────────────────────────────
    // Detect role (lab / farmer/consumer) and update UI
    // ─────────────────────────────────────────────
    updateStatus: async () => {
        const statusEl  = document.getElementById('status-bar');
        const roleEl    = document.getElementById('role-badge');
        const labPanel  = document.getElementById('lab-panel');
        const labNotice = document.getElementById('lab-notice');

        try {
            const isLab = await App.contract.methods.isLab(App.account).call();
            const short = App.account.substring(0, 6) + "..." + App.account.slice(-4);

            statusEl.innerText = "● Connected: " + short;
            statusEl.className = "status-online";

            if (isLab) {
                roleEl.innerText   = "🔬 You are the LAB";
                roleEl.className   = "role-badge role-lab";
                labPanel.style.display  = "block";
                labNotice.style.display = "none";
            } else {
                roleEl.innerText   = "🌿 Farmer / Consumer";
                roleEl.className   = "role-badge role-farmer";
                labPanel.style.display  = "none";
                labNotice.style.display = "block";
            }
        } catch (err) {
            console.error("Status update error:", err);
        }
    },

    // ─────────────────────────────────────────────
    // FARMER: create herb batch
    // ─────────────────────────────────────────────
    harvest: async () => {
        const name    = document.getElementById('name').value.trim();
        const loc     = document.getElementById('loc').value.trim();
        const btn     = document.getElementById('harvest-btn');
        const msgEl   = document.getElementById('harvest-msg');

        if (!name || !loc) {
            App.showMsg(msgEl, "❗ Please fill both Herb Name and Location.", "error");
            return;
        }

        try {
            btn.disabled    = true;
            btn.innerText   = "⏳ Creating...";
            msgEl.innerText = "";

            const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
            App.account = accounts[0];

            const tx = await App.contract.methods.harvestHerb(name, loc)
                .send({ from: App.account });

            // Read the herbCount to show new Batch ID
            const count = await App.contract.methods.herbCount().call();

            App.showMsg(msgEl, `✅ Batch #${count} created! (TX: ${tx.transactionHash.substring(0,12)}...)`, "success");
            document.getElementById('name').value = "";
            document.getElementById('loc').value  = "";

        } catch (err) {
            console.error(err);
            App.showMsg(msgEl, "❌ Transaction failed — check MetaMask.", "error");
        } finally {
            btn.disabled  = false;
            btn.innerText = "Create Batch";
        }
    },

    // ─────────────────────────────────────────────
    // LAB: verify herb (only lab wallet works)
    // ─────────────────────────────────────────────
    verify: async () => {
        const id     = document.getElementById('batchId').value.trim();
        const result = document.getElementById('purity').value.trim();   // ← NOW USED
        const btn    = document.getElementById('verify-btn');
        const msgEl  = document.getElementById('verify-msg');

        if (!id || !result) {
            App.showMsg(msgEl, "❗ Enter Batch ID and Lab Result.", "error");
            return;
        }

        try {
            btn.disabled    = true;
            btn.innerText   = "⏳ Verifying...";
            msgEl.innerText = "";

            const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
            App.account = accounts[0];

            // ── FIX: pass BOTH id AND result ──
            await App.contract.methods.verifyHerb(id, result)
                .send({ from: App.account });

            App.showMsg(msgEl, `✅ Batch #${id} verified!`, "success");
            document.getElementById('batchId').value = "";
            document.getElementById('purity').value  = "";

        } catch (err) {
            console.error(err);
            const msg = err.message.includes("Only lab")
                ? "❌ Your wallet is not the Lab wallet."
                : "❌ Transaction failed.";
            App.showMsg(msgEl, msg, "error");
        } finally {
            btn.disabled  = false;
            btn.innerText = "Verify Batch";
        }
    },

    // ─────────────────────────────────────────────
    // CONSUMER: check batch by ID
    // ─────────────────────────────────────────────
    check: async () => {
        const id      = document.getElementById('checkId').value.trim();
        const display = document.getElementById('result-display');
        const btn     = document.getElementById('check-btn');

        if (!id) {
            display.innerHTML = "<p class='err'>❗ Enter a Batch ID.</p>";
            return;
        }

        try {
            btn.disabled    = true;
            btn.innerText   = "⏳ Fetching...";
            display.innerHTML = "<p>Loading...</p>";

            const herb  = await App.contract.methods.herbs(id).call();
            const trace = await App.contract.methods.getTrace(id).call();

            // herb.id == 0 means it doesn't exist
            if (herb.id == 0) {
                display.innerHTML = "<p class='err'>❌ Batch ID not found.</p>";
                return;
            }

            const date = new Date(herb.harvestDate * 1000).toLocaleString();

            let historyHTML = "";
            trace.forEach(t => {
                const d = new Date(t.timestamp * 1000).toLocaleString();
                historyHTML += `
                    <li class="trace-item">
                        <span class="trace-stage">${t.stage}</span>
                        <span class="trace-data">${t.data}</span>
                        <span class="trace-time">${d}</span>
                    </li>`;
            });

            display.innerHTML = `
                <div class="result-card">
                    <div class="result-header">
                        <h3>🌿 ${herb.name}</h3>
                        <span class="badge ${herb.isVerified ? 'badge-verified' : 'badge-pending'}">
                            ${herb.isVerified ? "✅ Verified" : "⏳ Pending"}
                        </span>
                    </div>
                    <div class="result-grid">
                        <div><span class="label">📍 Location</span><span>${herb.location}</span></div>
                        <div><span class="label">👨‍🌾 Farmer</span><span class="mono">${herb.farmer.substring(0,10)}...</span></div>
                        <div><span class="label">📅 Harvested</span><span>${date}</span></div>
                        <div><span class="label">🧪 Lab Result</span><span>${herb.labResult || "Not yet verified"}</span></div>
                    </div>
                    <div class="trace-section">
                        <h4>📜 Journey History</h4>
                        <ul class="trace-list">${historyHTML}</ul>
                    </div>
                </div>`;

        } catch (err) {
            console.error(err);
            display.innerHTML = "<p class='err'>❌ Could not fetch batch. Check the ID.</p>";
        } finally {
            btn.disabled  = false;
            btn.innerText = "Check Batch";
        }
    },

    // ─────────────────────────────────────────────
    // UTILITY: show inline messages
    // ─────────────────────────────────────────────
    showMsg: (el, text, type) => {
        el.innerText  = text;
        el.className  = "inline-msg " + (type === "success" ? "msg-success" : "msg-error");
        // auto-clear after 6s
        setTimeout(() => { el.innerText = ""; el.className = ""; }, 6000);
    }
};

window.addEventListener('load', App.init);