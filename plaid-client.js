(() => {
  const connect = document.getElementById("plaid-connect");
  const refresh = document.getElementById("plaid-refresh");
  const disconnect = document.getElementById("plaid-disconnect");
  const status = document.getElementById("plaid-status");
  const output = document.getElementById("plaid-reports");
  let busy = false;
  let connected = false;

  function controls() {
    connect.hidden = connected;
    refresh.hidden = !connected;
    disconnect.hidden = !connected;
    connect.disabled = refresh.disabled = disconnect.disabled = busy;
  }

  async function request(url, body) {
    const response = await fetch(url, {
      method: body === undefined ? "GET" : "POST",
      headers: { "X-Rebuild-Client": "sandbox", ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Sandbox request failed.");
    return data;
  }

  function addText(parent, tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
  }

  function formatAmount(value, currency) {
    return `${Number(value).toFixed(2)} ${currency}`;
  }

  function render(report) {
    output.replaceChildren();
    addText(output, "h4", `Daily and weekly reports · ${report.today} UTC`);
    addText(output, "p", `Daily: ${report.today}. Weekly: ${report.weekStart} through ${report.today}, inclusive. Amounts are net posted transaction activity: purchases are positive and payments or credits are negative. Pending transactions are excluded.`);
    const currencies = Object.entries(report.summaries);
    if (!currencies.length) addText(output, "p", "No posted credit-card transactions were returned for these periods.");
    for (const [currency, summary] of currencies) {
      addText(output, "p", `${currency}: today ${formatAmount(summary.daily, currency)} (${summary.dailyCount} transactions); last 7 calendar days ${formatAmount(summary.weekly, currency)} (${summary.weeklyCount} transactions).`);
    }
    addText(output, "h4", "Reported card balances");
    if (!report.cards.length) addText(output, "p", "No credit accounts returned.");
    for (const card of report.cards) {
      const current = card.current === null ? "unavailable" : formatAmount(card.current, card.currency);
      const limit = card.limit === null ? "unavailable" : formatAmount(card.limit, card.currency);
      const utilization = card.utilization === null ? "unavailable" : `${card.utilization.toFixed(1)}%`;
      addText(output, "p", `${card.name}${card.mask ? ` (ending ${card.mask})` : ""}: balance ${current}; limit ${limit}; utilization ${utilization}.`);
    }
    if (report.suggestions.length) {
      addText(output, "h4", "Suggestions to consider");
      for (const suggestion of report.suggestions) addText(output, "p", suggestion);
    }
    addText(output, "p", "Balances are the latest values returned by Plaid and may not be current. Reports depend on transaction availability and do not predict credit scores or include scheduled notifications.");
  }

  async function showReport() {
    output.replaceChildren();
    status.textContent = "Loading sandbox report…";
    const data = await request("/api/report", {});
    render(data);
    status.textContent = "Sandbox report updated.";
  }

  function loadLink() {
    if (window.Plaid) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.plaid.com/link/v2/stable/link-initialize.js";
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        reject(new Error("Could not load Plaid Link. Check your connection and try again."));
      };
      document.head.append(script);
    });
  }

  connect.addEventListener("click", async () => {
    if (busy) return;
    busy = true;
    controls();
    try {
      status.textContent = "Preparing Plaid Sandbox Link…";
      const data = await request("/api/link-token", {});
      await loadLink();
      const handler = window.Plaid.create({
        token: data.linkToken,
        onSuccess: async publicToken => {
          try {
            status.textContent = "Connecting sandbox account…";
            await request("/api/exchange", { publicToken });
            connected = true;
            await showReport();
          } catch (error) {
            status.textContent = error.message;
          } finally {
            busy = false;
            controls();
            handler.destroy();
          }
        },
        onExit: error => {
          status.textContent = error ? "Plaid Link could not complete. Try again." : "Sandbox connection cancelled.";
          busy = false;
          controls();
          handler.destroy();
        }
      });
      handler.open();
    } catch (error) {
      status.textContent = error.message;
      busy = false;
      controls();
    }
  });

  refresh.addEventListener("click", async () => {
    busy = true;
    controls();
    try {
      await showReport();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      busy = false;
      controls();
    }
  });

  disconnect.addEventListener("click", async () => {
    busy = true;
    controls();
    try {
      await request("/api/disconnect", {});
      connected = false;
      output.replaceChildren();
      status.textContent = "Sandbox connection removed from Plaid.";
    } catch (error) {
      status.textContent = error.message;
    } finally {
      busy = false;
      controls();
    }
  });

  if (location.protocol === "file:") {
    connect.disabled = true;
    status.textContent = "Start the local sandbox server to use connected-card reports. Manual tools still work.";
  } else {
    busy = true;
    controls();
    request("/api/status").then(data => {
      connected = data.connected;
      if (!data.configured) {
        status.textContent = "Sandbox credentials are not configured on the local server.";
        connect.disabled = true;
      } else {
        status.textContent = connected ? "Sandbox account connected. Refresh to view reports." : "Ready to connect a Plaid test account.";
      }
      return data.configured;
    }).catch(() => {
      status.textContent = "Connected reports require the local sandbox server. Manual tools still work.";
      return false;
    }).then(configured => {
      busy = false;
      controls();
      if (!configured) connect.disabled = true;
    });
  }
})();
