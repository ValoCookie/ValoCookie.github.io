"use strict";

const projects = [
  {
    key: "osuRequests",
    repo: "ValoCookie/osuStreamDeck",
    exactAsset: /^(?:osuStreamDeck|OsuRequests)\.exe$/i,
    statusIds: ["osu-status", "osu-status-detail"],
    buttonIds: ["osu-download", "osu-download-detail"],
    fallback: "https://github.com/ValoCookie/osuStreamDeck/releases/latest"
  },
  {
    key: "streamFlight",
    repo: "ValoCookie/streamflight",
    exactAsset: /^(?:StreamPreflight|StreamFlight)\.exe$/i,
    statusIds: ["flight-status", "flight-status-detail"],
    buttonIds: ["flight-download", "flight-download-detail"],
    fallback: "https://github.com/ValoCookie/streamflight/releases/latest"
  }
];

function stableVersion(value) {
  const match = String(value || "").trim().match(/^v?(\d+\.\d+\.\d+)(?:\+[a-z0-9.-]+)?$/i);
  return match ? match[1] : "";
}

function downloadInfo(project, version, url) {
  const prefix = `https://github.com/${project.repo}/releases/download/v${version}/`;
  if (!version || typeof url !== "string" || !url.startsWith(prefix)) return null;
  const name = url.slice(prefix.length);
  return project.exactAsset.test(name) ? { version, url } : null;
}

function setText(ids, text) {
  for (const id of ids) {
    const element = document.getElementById(id);
    if (element) element.textContent = text;
  }
}

function setButtons(ids, text, href) {
  for (const id of ids) {
    const element = document.getElementById(id);
    if (!element) continue;
    element.textContent = text;
    element.href = href;
  }
}

function renderProject(project, info) {
  if (!info) {
    setText(project.statusIds, "Latest release");
    setButtons(project.buttonIds, "View latest release", project.fallback);
    return;
  }

  setText(project.statusIds, `Latest release · v${info.version}`);
  setButtons(project.buttonIds, `Download v${info.version}`, info.url);
}

async function loadManifest() {
  try {
    const response = await fetch(`/updates.json?ts=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) return {};
    const data = await response.json();
    return data?.apps || {};
  } catch {
    return {};
  }
}

async function loadGitHubRelease(project) {
  try {
    const response = await fetch(`https://api.github.com/repos/${project.repo}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-store"
    });
    if (!response.ok) return null;

    const release = await response.json();
    if (release.draft || release.prerelease || !Array.isArray(release.assets)) return null;
    const version = stableVersion(release.tag_name);
    for (const asset of release.assets) {
      if (asset?.state !== "uploaded" || !project.exactAsset.test(asset.name)) continue;
      const info = downloadInfo(project, version, asset.browser_download_url);
      if (info && info.url.endsWith(`/${asset.name}`)) return info;
    }
  } catch {
    // The website manifest still works when GitHub limits API calls.
  }
  return null;
}

function manifestInfo(project, apps) {
  const app = apps?.[project.key];
  if (!app || app.draft || app.prerelease || !/^[a-f0-9]{64}$/i.test(app.sha256)) return null;
  return downloadInfo(project, stableVersion(app.version), app.download_url);
}

function latestRelease(github, manifest) {
  if (!github || !manifest) return github || manifest;
  const published = github.version.split(".").map(Number);
  const listed = manifest.version.split(".").map(Number);
  for (let i = 0; i < published.length; i += 1) {
    if (published[i] !== listed[i]) return published[i] > listed[i] ? github : manifest;
  }
  return github;
}

async function loadDownloads() {
  const visible = projects.filter((project) =>
    project.buttonIds.some((id) => document.getElementById(id))
  );
  if (!visible.length) return;

  const manifest = loadManifest();
  await Promise.all(visible.map(async (project) => {
    const [github, apps] = await Promise.all([loadGitHubRelease(project), manifest]);
    renderProject(project, latestRelease(github, manifestInfo(project, apps)));
  }));
}

loadDownloads();

for (const element of document.querySelectorAll("[data-year]")) {
  element.textContent = new Date().getFullYear();
}
