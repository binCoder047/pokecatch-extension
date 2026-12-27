(function (global) {
  'use strict';

  // 自维护更新源。发布到自己的 GitHub 仓库后，把 owner 填成 GitHub 用户名即可；
  // 也可以在扩展的「插件更新 → 更新源设置」里临时覆盖，不用改这里。
  var DEFAULTS = {
    owner: 'binCoder047',
    repo: 'pokecatch-extension',
    branch: 'main',
    manifestUrl: '' // 可选：直接填完整 update.json 地址
  };

  var OVERRIDE_KEY = 'pcgUpdateSourceOverride';

  function repoSource(owner, repo, branch) {
    var b = branch || DEFAULTS.branch || 'main';
    var safeBranch = encodeURIComponent(b);
    return {
      kind: 'repo',
      owner: owner,
      repo: repo,
      branch: b,
      label: owner + '/' + repo,
      manifestUrls: [
        'https://raw.githubusercontent.com/' + owner + '/' + repo + '/' + b + '/update.json',
        'https://github.com/' + owner + '/' + repo + '/raw/' + b + '/update.json',
        'https://cdn.jsdelivr.net/gh/' + owner + '/' + repo + '@' + b + '/update.json'
      ],
      archiveUrls: [
        'https://github.com/' + owner + '/' + repo + '/archive/refs/heads/' + safeBranch + '.zip',
        'https://codeload.github.com/' + owner + '/' + repo + '/zip/refs/heads/' + safeBranch
      ]
    };
  }

  function parseSource(raw) {
    raw = String(raw || '').trim();
    if (!raw) {
      if (DEFAULTS.manifestUrl) raw = DEFAULTS.manifestUrl;
      else if (DEFAULTS.owner) raw = DEFAULTS.owner + '/' + DEFAULTS.repo;
      else return null;
    }
    if (/^https?:\/\//i.test(raw)) {
      var u;
      try { u = new URL(raw); } catch (e) { return null; }
      if (/\.json$/i.test(u.pathname)) {
        return { kind: 'manifest', manifestUrl: raw, label: u.host + u.pathname, manifestUrls: [raw], archiveUrls: [] };
      }
      if (/(^|\.)github\.com$/i.test(u.hostname)) {
        var parts = u.pathname.replace(/^\/+|\/+$/g, '').split('/');
        if (parts.length >= 2) {
          var owner = parts[0];
          var repo = parts[1].replace(/\.git$/i, '');
          var branch = DEFAULTS.branch;
          if (parts[2] === 'tree' && parts[3]) branch = decodeURIComponent(parts.slice(3).join('/'));
          if (owner && repo) return repoSource(owner, repo, branch);
        }
      }
      return { kind: 'manifest', manifestUrl: raw, label: raw, manifestUrls: [raw], archiveUrls: [] };
    }
    var m = raw.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
    if (m) return repoSource(m[1], m[2], DEFAULTS.branch);
    return null;
  }

  function parseOverride(raw) {
    if (raw != null && String(raw).trim()) return parseSource(String(raw).trim());
    return null;
  }

  function readStoredOverride() {
    return new Promise(function (resolve) {
      try {
        chrome.storage.local.get([OVERRIDE_KEY], function (o) {
          void chrome.runtime.lastError;
          resolve(String((o && o[OVERRIDE_KEY]) || ''));
        });
      } catch (e) { resolve(''); }
    });
  }

  function resolveSource(override) {
    var src = parseOverride(override);
    if (src) return src;
    if (override != null && String(override).trim()) return null;
    return parseSource('');
  }

  function getDefaultSource() {
    return parseSource('');
  }

  function isSourceConfigured(override) {
    return !!resolveSource(override);
  }

  function withCacheBust(url) {
    return url + (url.indexOf('?') >= 0 ? '&' : '?') + '_=' + Date.now();
  }

  function fetchManifest(source) {
    if (!source) return Promise.reject(new Error('尚未配置更新源'));
    var urls = source.manifestUrls || [];
    if (!urls.length) return Promise.reject(new Error('更新清单地址为空'));
    return new Promise(function (resolve, reject) {
      var errors = [], done = false, left = urls.length, controls = [];
      function fail() {
        if (done || left > 0) return;
        done = true;
        reject(new Error(errors.length ? '更新源不可用：' + errors[errors.length - 1] : '更新清单地址为空'));
      }
      urls.forEach(function (raw) {
        var ctl = new AbortController();
        controls.push(ctl);
        var timedOut = false;
        var cut = setTimeout(function () { timedOut = true; try { ctl.abort(); } catch (e) {} }, 4500);
        var url = withCacheBust(raw);
        fetch(url, { cache: 'no-store', signal: ctl.signal }).then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        }).then(function (data) {
          if (!data || typeof data !== 'object' || !String(data.version || '').trim()) {
            throw new Error('update.json 缺少 version 字段');
          }
          if (done) return;
          done = true;
          controls.forEach(function (c) { try { c.abort(); } catch (e) {} });
          resolve({ manifest: data, url: url });
        }).catch(function (err) {
          errors.push(timedOut ? '请求超时' : ((err && err.message) || String(err)));
        }).finally(function () {
          clearTimeout(cut);
          left--;
          fail();
        });
      });
    });
  }

  function candidateZipUrls(source, manifest) {
    var urls = [];
    var zipUrl = manifest && manifest.zipUrl ? String(manifest.zipUrl).trim() : '';
    if (zipUrl) urls.push(zipUrl);
    if (source && source.kind === 'repo' && Array.isArray(source.archiveUrls)) {
      for (var i = 0; i < source.archiveUrls.length; i++) urls.push(source.archiveUrls[i]);
    }
    var seen = {};
    return urls.filter(function (u) {
      if (!u || seen[u]) return false;
      seen[u] = true;
      return true;
    });
  }

  function zipNameFor(manifest, latest) {
    return (manifest && manifest.zipName) || ('pokecatch-extension-v' + (latest || 'latest') + '.zip');
  }

  function versionParts(v) {
    var m = String(v || '').trim().replace(/^v/i, '').match(/\d+/g);
    return m ? m.map(Number) : [];
  }

  function cmpVersion(a, b) {
    var x = versionParts(a), y = versionParts(b);
    var n = Math.max(x.length, y.length);
    for (var i = 0; i < n; i++) {
      var d = (x[i] || 0) - (y[i] || 0);
      if (d) return d < 0 ? -1 : 1;
    }
    return 0;
  }

  function hasUpdate(latest, current) {
    return !!latest && cmpVersion(latest, current) > 0;
  }

  global.PcgUpdateConfig = {
    OVERRIDE_KEY: OVERRIDE_KEY,
    parseSource: parseSource,
    resolveSource: resolveSource,
    getDefaultSource: getDefaultSource,
    readStoredOverride: readStoredOverride,
    isSourceConfigured: isSourceConfigured,
    fetchManifest: fetchManifest,
    candidateZipUrls: candidateZipUrls,
    zipNameFor: zipNameFor,
    cmpVersion: cmpVersion,
    hasUpdate: hasUpdate
  };
})(typeof self !== 'undefined' ? self : window);
