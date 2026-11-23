import { createClient } from "@supabase/supabase-js";
import { analyzeCards, makeRoadmap } from "./roadmap.js";

(() => {
  const $ = id => document.getElementById(id);
  const status = $("onboarding-status");
  const step = $("onboarding-step");
  const signout = $("onboarding-signout");
  const sections = {
    auth: $("onboarding-auth"),
    mfa: $("onboarding-mfa"),
    disclosure: $("onboarding-disclosure"),
    source: $("onboarding-source"),
    profile: $("onboarding-profile"),
    roadmap: $("onboarding-roadmap")
  };
  const labels = {
    auth: "1 of 5: Account and email verification",
    mfa: "2 of 5: Required MFA",
    disclosure: "3 of 5: Draft notices",
    source: "4 of 5: Data source",
    profile: "5 of 5: Financial profile and analysis",
    roadmap: "Roadmap preview"
  };
  let client;
  let user;
  let factorId;
  let profile;
  let analysis;
  let source;
  let acknowledged = false;
  let busy = false;

  function show(stage) {
    Object.entries(sections).forEach(([name, element]) => { element.hidden = name !== stage; });
    step.textContent = labels[stage] || "";
    signout.hidden = !user;
  }

  function message(error) {
    status.textContent = error?.message || "The request could not be completed. Try again.";
  }

  async function run(action) {
    if (busy) return;
    busy = true;
    try {
      await action();
    } catch (error) {
      message(error);
    } finally {
      busy = false;
    }
  }

  async function requireUser() {
    const result = await client.auth.getUser();
    if (result.error) throw result.error;
    if (!result.data.user?.email_confirmed_at) {
      await client.auth.signOut();
      user = null;
      show("auth");
      throw new Error("Confirm your email before continuing. Email confirmation must be enabled in the Supabase test project.");
    }
    user = result.data.user;
    signout.hidden = false;
  }

  async function loadProfile() {
    const result = await client.from("onboarding_profiles").select("*").eq("user_id", user.id).maybeSingle();
    if (result.error) throw result.error;
    profile = result.data;
    if (!profile) {
      show("disclosure");
      status.textContent = "MFA verified. Review the draft notices.";
      return;
    }
    acknowledged = true;
    source = profile.data_source;
    sections.profile.elements.goal.value = profile.goal;
    sections.profile.elements.budget.value = profile.monthly_budget;
    sections.profile.elements.priority.value = profile.priority;
    renderRoadmap();
    status.textContent = "Saved preview profile loaded. Card analysis is not saved; edit the profile to analyze current card data again.";
  }

  async function continueAfterAuth() {
    await requireUser();
    const assurance = await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (assurance.error) throw assurance.error;
    if (assurance.data.currentLevel === "aal2") {
      await loadProfile();
      return;
    }
    const factors = await client.auth.mfa.listFactors();
    if (factors.error) throw factors.error;
    const verified = factors.data.totp.find(factor => factor.status === "verified");
    factorId = verified?.id;
    $("onboarding-mfa-enroll").hidden = Boolean(factorId);
    $("onboarding-mfa-form").hidden = !factorId;
    $("onboarding-mfa-setup").hidden = true;
    $("onboarding-mfa-description").textContent = factorId
      ? "Enter the code from your authenticator app to continue."
      : "Set up an authenticator app to protect this account.";
    show("mfa");
    status.textContent = "MFA is required before accessing the profile.";
  }

  sections.auth.addEventListener("submit", event => {
    event.preventDefault();
    run(async () => {
      const email = sections.auth.elements.email.value.trim();
      const password = sections.auth.elements.password.value;
      const signup = event.submitter?.value !== "signin";
      status.textContent = signup ? "Creating test account…" : "Signing in…";
      const result = signup
        ? await client.auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}${location.pathname}#onboarding` } })
        : await client.auth.signInWithPassword({ email, password });
      sections.auth.elements.password.value = "";
      if (result.error) throw result.error;
      if (signup && !result.data.session) {
        status.textContent = "If the account can be created, check your email for a confirmation link, then return to this page.";
        return;
      }
      await continueAfterAuth();
    });
  });

  $("onboarding-mfa-enroll").addEventListener("click", () => run(async () => {
    const result = await client.auth.mfa.enroll({ factorType: "totp", friendlyName: "REBUILD authenticator" });
    if (result.error) throw result.error;
    const totp = result.data.totp;
    if (!totp || typeof totp.qr_code !== "string" ||
        !totp.qr_code.startsWith("data:image/svg+xml") || typeof totp.secret !== "string") {
      throw new Error("Authenticator setup data was unavailable. Try again.");
    }
    factorId = result.data.id;
    $("onboarding-mfa-qr").src = totp.qr_code;
    $("onboarding-mfa-secret").textContent = totp.secret;
    $("onboarding-mfa-setup").hidden = false;
    $("onboarding-mfa-form").hidden = false;
    $("onboarding-mfa-enroll").hidden = true;
    status.textContent = "Scan the code, then enter the current authenticator code.";
  }));

  $("onboarding-mfa-form").addEventListener("submit", event => {
    event.preventDefault();
    run(async () => {
      const input = $("onboarding-mfa-form").elements.code;
      const result = await client.auth.mfa.challengeAndVerify({ factorId, code: input.value });
      input.value = "";
      if (result.error) throw result.error;
      $("onboarding-mfa-secret").textContent = "";
      $("onboarding-mfa-qr").removeAttribute("src");
      await continueAfterAuth();
    });
  });

  sections.disclosure.addEventListener("submit", event => {
    event.preventDefault();
    acknowledged = true;
    show("source");
    status.textContent = "Draft notices acknowledged for this preview only.";
  });

  sections.source.addEventListener("submit", event => {
    event.preventDefault();
    source = new FormData(sections.source).get("source");
    show("profile");
    status.textContent = source === "sandbox"
      ? "Make sure a sandbox test card is connected before analyzing."
      : "Enter card information in the planner below before analyzing.";
  });

  async function getCardAnalysis() {
    let cards;
    if (source === "sandbox") {
      const response = await fetch("/api/report", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Rebuild-Client": "sandbox" },
        body: "{}"
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not load sandbox card data.");
      cards = result.cards.filter(card => card.currency === "USD").map(card => ({
        balance: card.current,
        limit: card.limit
      }));
      if (!cards.length) throw new Error("No USD credit cards are available from the sandbox connection.");
    } else {
      cards = window.readCards();
    }
    const result = analyzeCards(cards);
    if (!result) throw new Error("Enter at least one valid card balance and limit before analysis.");
    return result;
  }

  async function saveProfile(value) {
    const result = await client.from("onboarding_profiles").upsert(value).select().single();
    if (result.error) throw result.error;
    profile = result.data;
  }

  sections.profile.addEventListener("submit", event => {
    event.preventDefault();
    run(async () => {
      if (!acknowledged || !user || !source) throw new Error("Complete the earlier onboarding steps before saving.");
      const data = new FormData(sections.profile);
      status.textContent = "Analyzing the available card data…";
      const currentAnalysis = await getCardAnalysis();
      const updated = {
        user_id: user.id,
        draft_disclosure_version: "preview-1",
        data_source: source,
        goal: data.get("goal"),
        monthly_budget: Number(data.get("budget")),
        priority: data.get("priority"),
        roadmap_completed: profile?.roadmap_completed || [],
        draft_acknowledged_at: profile?.draft_acknowledged_at || new Date().toISOString(),
        updated_at: new Date().toISOString()
      };
      await saveProfile(updated);
      analysis = currentAnalysis;
      renderRoadmap();
      status.textContent = "Preview profile saved. Card balances and limits were not saved to Supabase.";
    });
  });

  function renderRoadmap() {
    const plan = makeRoadmap(profile.goal, profile.priority, profile.monthly_budget, analysis);
    $("onboarding-analysis").textContent = `${plan.finding} Payment history, negative accounts, and credit-report accuracy were not verified.`;
    const container = $("onboarding-actions");
    container.replaceChildren();
    const complete = profile.roadmap_completed || [];
    $("onboarding-progress").textContent = `${plan.steps.filter(item => complete.includes(item.id)).length} of ${plan.steps.length} steps marked complete.`;
    plan.steps.forEach(item => {
      const label = document.createElement("label");
      label.className = "onboarding-task";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = complete.includes(item.id);
      const text = document.createElement("span");
      const heading = document.createElement("strong");
      heading.textContent = `${item.period}: `;
      text.append(heading, document.createTextNode(item.text));
      label.append(checkbox, text);
      checkbox.addEventListener("change", () => run(async () => {
        const selected = checkbox.checked
          ? [...new Set([...complete, item.id])]
          : complete.filter(value => value !== item.id);
        container.querySelectorAll("input").forEach(input => { input.disabled = true; });
        try {
          await saveProfile({ ...profile, roadmap_completed: selected, updated_at: new Date().toISOString() });
          renderRoadmap();
          status.textContent = "Roadmap progress saved.";
        } catch (error) {
          checkbox.checked = !checkbox.checked;
          container.querySelectorAll("input").forEach(input => { input.disabled = false; });
          throw error;
        }
      }));
      container.append(label);
    });
    show("roadmap");
  }

  $("onboarding-edit").addEventListener("click", () => {
    const selected = sections.source.querySelector(`input[value="${profile.data_source}"]`);
    if (selected) selected.checked = true;
    show("source");
    status.textContent = "Choose a data source, then update and reanalyze your profile.";
  });

  $("onboarding-delete").addEventListener("click", () => run(async () => {
    if (!window.confirm("Delete your saved onboarding profile and roadmap progress? Your account will remain.")) return;
    const result = await client.from("onboarding_profiles").delete().eq("user_id", user.id);
    if (result.error) throw result.error;
    profile = null;
    analysis = null;
    acknowledged = false;
    sections.disclosure.reset();
    show("disclosure");
    status.textContent = "Saved preview profile and roadmap progress deleted. Your Supabase account remains.";
  }));

  signout.addEventListener("click", () => run(async () => {
    const result = await client.auth.signOut();
    if (result.error) throw result.error;
    user = null;
    factorId = null;
    profile = null;
    analysis = null;
    acknowledged = false;
    source = null;
    sections.auth.reset();
    sections.disclosure.reset();
    sections.source.reset();
    sections.profile.reset();
    $("onboarding-mfa-form").reset();
    $("onboarding-mfa-secret").textContent = "";
    $("onboarding-mfa-qr").removeAttribute("src");
    $("onboarding-analysis").textContent = "";
    $("onboarding-progress").textContent = "";
    $("onboarding-actions").replaceChildren();
    show("auth");
    status.textContent = "Signed out.";
  }));

  async function initialize() {
    if (location.protocol === "file:") {
      status.textContent = "Onboarding preview requires the local server and a configured Supabase test project. Manual tools remain available.";
      return;
    }
    const response = await fetch("/api/onboarding-config", { headers: { "X-Rebuild-Client": "sandbox" } });
    if (!response.ok) throw new Error("The onboarding configuration could not be loaded.");
    const config = await response.json();
    if (!config.configured) {
      status.textContent = "Onboarding preview is not configured. See the README for Supabase test-project setup.";
      return;
    }
    client = createClient(config.url, config.key, {
      auth: { storage: window.sessionStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    const session = await client.auth.getSession();
    if (session.error) throw session.error;
    if (session.data.session) await continueAfterAuth();
    else {
      show("auth");
      status.textContent = "Ready to create a test account or sign in.";
    }
  }

  run(initialize);
})();
