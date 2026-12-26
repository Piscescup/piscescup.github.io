import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { root } from './site-files.mjs';
import { escapeHtml as esc, translateHtml } from './locales.mjs';
import { snippet } from './dependencies.mjs';

// Editorial order and type treatments only. Project facts, destinations and
// snippets come from exactly the same sources as the standalone pages.
const posters = {
  'linq-for-java': '<span class="query">LINQ</span>',
  'pcommon-lib': '<span class="common">{<i>p</i>}</span>',
  'carpet-gui': '<span class="carpet">Carpet <b>GUI</b></span>',
  'mc-wiki': '<span class="languages">zh_cn<br>en_us</span>',
  'more-advancements': '<span class="more">++</span>',
  'piscescup-easy': '<span class="easy">/pc_easy</span>',
  'commons-lib': '<span class="interval">[1, 10)</span>',
  'teamcraft': '<span class="team">@<i>a</i></span>',
  'clear-f3': '<span class="debug">F3</span>',
  'calc-commands': '<span class="calc">64 × 27</span>',
  'pcmc-dev-lib': '<span class="register">.register()</span>',
  'pc-develop-lib': '<span class="version">V<sup>2</sup></span>'
};

const featured = {
  'mc-wiki': '<span class="command"><span>/</span>wik<span>i</span></span>',
  'linq-for-java': '<span class="predicate">.where(…)</span>',
  'carpet-gui': '<span class="switch">On<span>/</span><i>Off</i></span>',
  'pcommon-lib': '<span class="dependency">&lt;dependency&gt;</span>'
};

const screens = {
  'mc-wiki': ['mc-wiki-screen.png', 1920, 991],
  'carpet-gui': ['carpet-gui-screen.png', 1920, 991],
  'piscescup-easy': ['pc-easy-screen.png', 1920, 1032]
};
const exampleClasses = { 'linq-for-java': 'StudentQuery', 'commons-lib': 'IntervalChecks' };

const number = index => String(index).padStart(2, '0');
const page = p => `./projects/${p.slug}.html`;
const label = (key, tag = 'span') => `<${tag} data-i18n="${key}"></${tag}>`;
const external = (url, text, attributes = '') =>
  `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer"${attributes}>${text} <span aria-hidden="true">↗</span></a>`;

// Compose complete 12-column rows, including when new projects are added.
export function gallerySpans(count, category = 'all') {
  const pattern = category === 'all' ? [[7, 5], [4, 4, 4], [6, 6], [4, 4, 4]]
    : category === 'general' ? [[4, 4, 4]] : [[6, 6], [4, 4, 4], [7, 5]];
  const spans = [];
  for (let i = 0; spans.length < count; ++i) {
    const row = pattern[i % pattern.length];
    const remaining = count - spans.length;
    if (remaining === 1) spans.push(12);
    else if (remaining === 2) spans.push(...(row.length === 2 ? row : [6, 6]));
    else if (remaining === 3) spans.push(4, 4, 4);
    else if (remaining === 4 && row.length === 3) spans.push(6, 6);
    else spans.push(...row);
  }
  return spans;
}

function kind(project) {
  const java = project.category === 'general';
  const fact = project.facts.find(item => item.labelKey === (java ? 'project.runtime' : 'project.platform'));
  const platform = fact?.value?.replace(/^Minecraft /, '') || (java ? 'Java' : 'Minecraft');
  const library = java || project.slug === 'pcmc-dev-lib' || project.slug === 'pc-develop-lib';
  return `<span translate="no">${esc(platform)}</span> <span class="type" data-i18n="home.${library ? 'library' : 'mod'}"></span>`;
}

function slide(project, index, shortKey) {
  const active = index === 0;
  return `      <a class="slide${active ? ' current' : ''}" href="${page(project)}" data-feature="${project.slug}" data-category="${project.category}"${active ? '' : ' aria-hidden="true" tabindex="-1"'}>
        <span class="poster" aria-hidden="true" translate="no">${featured[project.slug]}</span>
        <span class="caption">
          <strong translate="no">${esc(project.name)}</strong>
          ${label(shortKey)}
        </span>
      </a>`;
}

function record(project, index, width, filteredWidth, shortKey) {
  const { slug, name, category, repository, glyph } = project;
  const poster = posters[slug] || `<span class="glyph">${esc(glyph)}</span>`;
  return `        <li class="record" data-project="${slug}" data-category="${category}" data-span="${width}" data-filtered-span="${filteredWidth}">
          <div class="art poster" data-cover="${slug}" aria-hidden="true" translate="no">${poster}</div>
          <span class="number" aria-hidden="true">${number(index + 1)}</span>
          <h2><a class="open" href="${page(project)}" translate="no">${esc(name)}</a></h2>
          <p class="summary" data-i18n="${shortKey}"></p>
          <span class="kind">${kind(project)}</span>
          <div class="actions">
            ${external(repository, 'GitHub', ` class="source" aria-label="${esc(name)} · GitHub"`)}
            <span class="expand" aria-hidden="true">+</span>
          </div>
        </li>`;
}

function destinations(project) {
  const links = [external(project.repository, 'GitHub')];
  const platforms = { modrinth: 'Modrinth', curseforge: 'CurseForge', github: 'Releases' };
  for (const [platform, url] of Object.entries(project.downloads || {})) {
    links.push(external(url, platforms[platform]));
  }
  if (project.javadoc) links.push(`<a href="./javadoc/${project.slug}.html">Javadoc</a>`);
  if (project.dependency) links.push(`<a href="${page(project)}#getting-started">${label('home.maven')}</a>`);
  if (links.length === 1) links.push(label('home.missingDownload'));
  return links.join('\n      ');
}

function codeSample(project, examples) {
  const className = exampleClasses[project.slug];
  if (className) {
    const item = examples[project.slug].items.find(item => item.className === className);
    const body = item?.code.match(/public static void main\(String\[\] args\) \{\n([\s\S]*?)\n\s*System\.out\./)?.[1];
    assert(body, `Missing homepage excerpt from ${className}.java`);
    return [className + '.java', body.replace(/^ {8}/gm, '').trimEnd()];
  }
  const d = project.dependency;
  if (d) return ['Maven · pom.xml', snippet('maven', d.groupId, d.artifactId, d.defaultVersion)];
}

function evidence(project, examples) {
  const sample = codeSample(project, examples);
  if (sample) {
    const [file, code] = sample;
    const notice = project.dependency?.status === 'source' && file.endsWith('.xml')
      ? label('home.sourceBuild', 'p') : '';
    return `<div class="code-heading"><h3 translate="no">${esc(file)}</h3><button type="button" data-copy data-i18n="home.code.copy" aria-live="polite"></button></div>
      <div class="example"><pre tabindex="0" translate="no"><code>${esc(code)}</code></pre></div>${notice}`;
  }
  if (screens[project.slug]) {
    const [file, width, height] = screens[project.slug];
    const src = './assets/piscescup-brand/' + file;
    return `${label('home.screenshot', 'h3')}
      <div class="example"><a href="${src}" target="_blank" rel="noopener noreferrer"><img src="${src}" width="${width}" height="${height}" alt="" data-i18n-alt="home.screenshot.${project.slug}"></a></div>`;
  }
  return `${label('home.preview', 'h3')}
      <div class="example"><div class="placeholder"><span translate="no">${esc(project.name)}</span>${label('home.missingScreen')}</div></div>`;
}

function detail(project, examples) {
  const features = project.features.slice(0, 3).map(feature => label(feature.titleKey, 'li'));
  const facts = project.facts.filter(fact => fact.labelKey !== 'project.author')
    .map(fact => `<div>${label(fact.labelKey, 'dt')}<dd>${fact.valueKey ? label(fact.valueKey) : esc(fact.value)}</dd></div>`);
  return `  <template data-detail="${project.slug}">
    <p class="lead" data-i18n="${project.leadKey}"></p>
    <div class="destinations">
      ${destinations(project)}
    </div>
    <section class="evidence">
      ${evidence(project, examples)}
    </section>
    <section>${label('home.features', 'h3')}<ul class="features">${features.join('')}</ul></section>
    <section>${label('home.stack', 'h3')}<dl class="facts">${facts.join('')}</dl></section>
    <div class="detail-foot"><a href="${page(project)}">${label('home.fullPage')} <span aria-hidden="true">→</span></a></div>
  </template>`;
}

export async function renderHome({ zh, projects, examples }) {
  const template = await readFile(path.join(root, 'templates/home.html'), 'utf8');
  const bySlug = new Map(projects.map(p => [p.slug, p]));
  const ordered = [...new Set([...Object.keys(posters), ...bySlug.keys()])].map(slug => bySlug.get(slug)).filter(Boolean);
  const covers = Object.keys(featured).map(slug => bySlug.get(slug)).filter(Boolean);
  const summary = p => Object.hasOwn(zh, 'home.short.' + p.slug) ? 'home.short.' + p.slug : p.summaryKey;
  const widths = gallerySpans(ordered.length);
  const filtered = new Map();
  const counts = { COUNT_all: ordered.length };
  for (const category of ['general', 'minecraft']) {
    const group = ordered.filter(p => p.category === category);
    const spans = gallerySpans(group.length, category);
    group.forEach((p, i) => filtered.set(p.slug, spans[i]));
    counts['COUNT_' + category] = group.length;
    assert(covers.some(p => p.category === category), 'No featured project for ' + category);
  }
  const slots = {
    ...counts, YEAR: new Date().getUTCFullYear(), FIRST: covers[0].slug, TOTAL: number(covers.length),
    SLIDES: covers.map((p, i) => slide(p, i, summary(p))).join('\n'),
    RECORDS: ordered.map((p, i) => record(p, i, widths[i], filtered.get(p.slug), summary(p))).join('\n'),
    DETAILS: ordered.map(p => detail(p, examples)).join('\n')
  };
  const html = template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    assert(Object.hasOwn(slots, key), 'Unknown homepage slot ' + key);
    return slots[key];
  });
  return translateHtml(html, zh).trimEnd() + '\n';
}
