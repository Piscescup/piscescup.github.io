import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { root, publicFiles } from './site-files.mjs';
import { renderHome } from './home.mjs';
import { loadLocales, translateHtml, bundleLocales, escapeHtml as esc } from './locales.mjs';
import { dependencyWidget, validateDependency } from './dependencies.mjs';
import { loadExamples, renderExamples } from './examples.mjs';
import { loadTutorials } from './tutorials.mjs';
import { loadTools } from './tools.mjs';
import '../js/javadoc-status.js';

const files = await publicFiles();
const published = new Set(files);
const dictionaries = await loadLocales();
const projects = JSON.parse(await readFile(path.join(root, 'data/projects.json'), 'utf8'));
const examples = await loadExamples();
const chapters = await loadTutorials();
const tools = await loadTools();
const pages = new Map();
const base = 'https://portfolio.invalid/';
const attributes = tag => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(match => [match[1], match[2]]));
const targetFile = url => decodeURIComponent(url.pathname.slice(1)) + (url.pathname.endsWith('/') ? 'index.html' : '');
assert(!files.some(file => file.startsWith('en/')), 'Language-specific page directories must not be published.');
assert.equal(await readFile(path.join(root, 'js/translations.js'), 'utf8'), bundleLocales(dictionaries), 'Stale translation bundle: run npm run generate.');

for (const file of files.filter(file => file.endsWith('.html'))) {
  const html = await readFile(path.join(root, file), 'utf8');
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(ids.length, new Set(ids).size, file + ': duplicate IDs');
  assert.equal([...html.matchAll(/<h1[\s>]/g)].length, 1, file + ': one page heading required');
  assert.match(html, /<html lang="zh-CN">/, file + ': Chinese fallback required');
  assert.match(html, /<meta name="description" content="[^"]+"/, file + ': missing description');
  for (const [,key] of html.matchAll(/\bdata-i18n(?:-(?:aria-label|alt|content|placeholder|title))?="([^"]+)"/g)) {
    for (const [language,dict] of Object.entries(dictionaries)) assert(Object.hasOwn(dict,key), file + ': missing ' + language + ' translation ' + key);
  }
  assert.equal(translateHtml(html,dictionaries['zh-CN']),html, file + ': stale Chinese fallback; run npm run generate.');
  const english = translateHtml(html,dictionaries.en).replace(/<!--[\s\S]*?-->/g,'').replace(/>中文</g,'><')
    // Deliberately bilingual Settings paths remain visible in either UI language.
    .replace(/<dd lang="zh-CN" translate="no" class="notranslate">[^<]*<\/dd>/g, '');
  assert.doesNotMatch(english, /[\u3400-\u9fff]/, file + ': text or accessibility labels without a translation key');
  for (const language of ['zh-CN','en']) assert.match(html, new RegExp('data-language="' + language + '"'), file + ': missing language button');
  pages.set(file, { html, ids: new Set(ids) });
}
let checkedLinks = 0;
for (const [file,page] of pages) {
  const links = [...page.html.matchAll(/<(?:a|link|script|img)\b[^>]*>/g)].map(match => attributes(match[0]));
  for (const a of links) {
    const href = a.href ?? a.src;
    assert(href && href !== '#', file + ': empty destination');
    if (a.target === '_blank') assert(a.rel?.includes('noopener'),file + ': unsafe external link');
    const url = new URL(href,new URL(file,base));
    if (url.origin !== new URL(base).origin) continue;
    const target = targetFile(url);
    assert(published.has(target),file + ': missing local target ' + href);
    assert(!target.startsWith('en/'),file + ': obsolete language directory link');
    if (url.hash) assert(pages.get(target)?.ids.has(decodeURIComponent(url.hash.slice(1))),file + ': missing section ' + href);
    checkedLinks++;
  }
  for (const language of ['zh-CN','en']) {
    const alternate = links.find(a => a.rel === 'alternate' && a.hreflang === language);
    assert(alternate,file + ': missing alternate for ' + language);
    const url = new URL(alternate.href,new URL(file,base));
    assert.equal(targetFile(url),file,file + ': alternate must use the same HTML page');
    assert.equal(url.searchParams.get('lang'),language,file + ': wrong alternate language');
  }
}
const categories = ['minecraft', 'general'];
assert.deepEqual([...new Set(projects.map(p => p.category))].sort(), [...categories].sort(), 'Expected exactly two project categories.');
const home = pages.get('index.html').html;
assert.equal(home, await renderHome({ zh: dictionaries['zh-CN'], projects, examples }), 'Stale homepage: run npm run generate.');
assert.doesNotMatch(home, /preview-v0|intro-boot\.js|js\/intro\.js|\{\{\w+\}\}/, 'Remove prototype references and unresolved tokens.');
const expectedSlugs = projects.map(p => p.slug).sort();
for (const attr of ['data-project', 'data-detail']) {
  const actual = [...home.matchAll(new RegExp(attr + '="([^"]+)"', 'g'))].map(match => match[1]).sort();
  assert.deepEqual(actual, expectedSlugs, 'Expected one ' + attr + ' per project.');
}
const covers = [...home.matchAll(/data-feature="([^"]+)"/g)].map(match => match[1]);
assert.equal(covers.length, 4, 'Expected four featured projects.');
assert.equal(new Set(covers).size, covers.length, 'Repeated cover.');
assert(covers.every(slug => expectedSlugs.includes(slug)), 'Featured project is missing from the catalog.');
assert.equal([...home.matchAll(/class="slide current"/g)].length, 1, 'One visible cover is required without JavaScript.');
assert(home.includes('<dialog id="detail" aria-labelledby="detail-name">'));
for (const category of ['all', ...categories]) {
  const count = projects.filter(p => category === 'all' || p.category === category).length;
  assert.match(home, new RegExp('data-filter="' + category + '".*?<sup>' + count + '</sup>'), 'Incorrect count for ' + category);
}
for (const project of projects) {
  const { slug, repository, downloads } = project;
  const row = home.split('data-project="' + slug + '"')[1].split('</li>')[0];
  const detail = home.split('data-detail="' + slug + '"')[1].split('</template>')[0];
  for (const html of [row, detail]) {
    assert(html.includes('href="./projects/' + slug + '.html"'), 'Missing project link: ' + slug);
    assert(html.includes('href="' + esc(repository) + '"'), 'Wrong repository: ' + slug);
  }
  assert(row.includes('data-category="' + project.category + '"'));
  assert(detail.includes('data-i18n="' + project.leadKey + '"'));
  for (const url of Object.values(downloads || {})) assert(detail.includes('href="' + esc(url) + '"'), 'Missing download for ' + slug);
  if (downloads && !Object.keys(downloads).length) assert(detail.includes('data-i18n="home.missingDownload"'));
  if (project.category === 'minecraft' && !detail.includes('<img ')) assert(detail.includes('data-i18n="home.missingScreen"'));
  if (project.dependency) assert(detail.includes('href="./projects/' + slug + '.html#getting-started"'));
}
for (const category of categories) assert(home.includes(`categories/${category}.html`), 'index.html: missing category entry');
assert(home.includes('tutorials/index.html'), 'index.html: missing the tutorial direction');
assert(home.includes('tools/index.html'), 'index.html: missing the tools direction');
for (const file of ['projects/index.html', 'categories/index.html']) {
  assert.equal([...pages.get(file).html.matchAll(/class="category-card /g)].length, 2, file + ': expected two category entry cards');
  for (const category of categories) assert(pages.get(file).html.includes(`categories/${category}.html`), file + ': missing category entry');
}
for (const category of categories) {
  const html = pages.get(`categories/${category}.html`)?.html;
  assert(html, 'Missing category page: ' + category);
  const actual = [...html.matchAll(/data-project="([^"]+)"/g)].map(match => match[1]).sort();
  assert.deepEqual(actual, projects.filter(p => p.category === category).map(p => p.slug).sort(), 'Category contains the wrong projects: ' + category);
}
for (const project of projects) {
  assert(pages.has('projects/' + project.slug + '.html'),'Missing project page: ' + project.slug);
  for (const file of [`categories/${project.category}.html`, 'tags/index.html']) {
    assert(pages.get(file).html.includes('projects/' + project.slug + '.html'),file + ': missing project ' + project.slug);
  }
  const detail = pages.get(`projects/${project.slug}.html`).html;
  assert(detail.includes(`categories/${project.category}.html`), 'Missing return link to project category.');
  if (project.downloads) {
    const download = pages.get(`downloads/${project.slug}.html`)?.html;
    assert(download, 'Missing Mod download page: ' + project.slug);
    for (const html of [detail, pages.get('categories/minecraft.html').html, pages.get('tags/index.html').html]) {
      assert(html.includes(`downloads/${project.slug}.html`), 'Missing Mod download entry: ' + project.slug);
    }
    for (const platform of ['modrinth', 'curseforge', 'github']) {
      if (project.downloads[platform]) assert(download.includes(`href="${project.downloads[platform]}"`), 'Incorrect platform URL.');
      else assert(!download.includes(`data-i18n="downloads.${platform}"`), 'Missing platform URL must not offer a download link.');
    }
  }
  if (project.dependency) {
    validateDependency(project.dependency);
    assert(detail.includes(dependencyWidget(project, dictionaries['zh-CN'])), 'Stale dependency widget: ' + project.slug);
    for (const script of ['clipboard', 'dependency-formats', 'dependencies']) assert(detail.includes(`src="../js/${script}.js"`), 'Missing dependency script.');
    assert.equal([...detail.matchAll(/data-dependency-tab=/g)].length, 5, 'Expected five dependency tabs.');
    assert.equal([...detail.matchAll(/data-dependency-copy hidden/g)].length, 4, 'Copy controls must progressively enhance static snippets.');
    if (project.dependency.status === 'source') assert(!detail.includes('data-dependency-download='), 'Unverified releases must not have download links.');
  }
  if (project.javadoc) {
    const doc = pages.get(`javadoc/${project.slug}.html`)?.html;
    assert(doc, 'Missing Javadoc navigation page: ' + project.slug);
    assert(detail.includes(`javadoc/${project.slug}.html`), 'Project is missing its Javadoc entry.');
    assert(pages.get('categories/general.html').html.includes(`javadoc/${project.slug}.html`), 'General category is missing its Javadoc entry.');
    const groupId = project.javadoc.groupId || project.dependency?.groupId || 'io.github.piscescup';
    const artifactId = project.javadoc.artifactId || project.dependency?.artifactId || project.slug;
    assert(doc.includes('data-javadoc data-group-id="' + groupId + '" data-artifact-id="' + artifactId + '"'), 'Missing dynamic Javadoc coordinates.');
    const urls = globalThis.siteJavadoc.urls(groupId, artifactId);
    for (const url of [urls.doc, urls.versions]) assert(doc.includes(`href="${url}"`), 'Missing permanent Javadoc destination.');
    for (const script of ['javadoc-status', 'javadoc']) assert(doc.includes(`src="../js/${script}.js"`), 'Missing Javadoc script.');
    assert(doc.includes('data-javadoc-retry hidden'), 'Javadoc retry must progressively enhance the page.');
    assert(!doc.includes('data-i18n="javadoc.unavailable"'), 'Do not report missing documentation from a static snapshot.');
  }
}
const linq = pages.get('projects/linq-for-java.html').html;
for (const [slug, group] of Object.entries(examples)) {
  assert(projects.some(project => project.slug === slug && project.category === 'general'), 'Unknown general library for examples.');
  const detail = pages.get(`projects/${slug}.html`).html;
  assert(detail.includes(renderExamples(group, dictionaries['zh-CN'])), 'Stale README examples: ' + slug);
  assert(detail.includes('href="#examples"'), 'Missing examples navigation: ' + slug);
  assert(detail.includes('src="../js/code-examples.js"'), 'Missing code example script.');
  assert.equal([...detail.matchAll(/data-example-code/g)].length, group.items.length, 'Example count differs from source.');
  assert.equal([...detail.matchAll(/data-example-copy hidden/g)].length, group.items.length, 'Code copy must progressively enhance static content.');
  for (const item of group.items) assert(!published.has(item.file), 'Java source files are embedded, not published as separate downloads.');
}
for (const term of ['Int', 'Long', 'Double']) assert(linq.includes(`<span translate="no" class="notranslate">${term}</span>`), 'Technical sequence name must not be translated: ' + term);
for (const [file, page] of pages) {
  assert(page.html.includes('data-i18n="nav.tutorials"'), file + ': missing tutorial navigation');
  assert(page.html.includes('data-i18n="nav.tools"'), file + ': missing tools navigation');
}
const course = pages.get('tutorials/index.html')?.html;
assert(course, 'Missing tutorial overview.');
assert(pages.get('index.html').html.includes('id="tutorials"'), 'Missing tutorial entry on the homepage.');
for (const chapter of chapters) {
  const file = `tutorials/${chapter.slug}.html`;
  const html = pages.get(file)?.html;
  assert(html, 'Missing chapter: ' + chapter.slug);
  assert(course.includes(`data-tutorial-card="${chapter.slug}"`), 'Chapter missing from the course index.');
  assert(html.includes(`data-tutorial-chapter="${chapter.slug}"`), 'Chapter missing from the chapter navigation.');
  assert(html.includes('data-page="tutorial"'), 'Chapter must activate the tutorial navigation.');
  for (const section of chapter.sections) assert(pages.get(file).ids.has(section.id), 'Missing chapter section: ' + section.id);
  if (chapter.status === 'content-pending') assert(html.includes('data-i18n="tutorial.pending.title"'), 'An unpublished body needs an honest pending state.');
  else assert(!html.includes('data-i18n="tutorial.pending.title"'), 'A published chapter must not display the pending state.');
  if (chapter.referenceFile) {
    assert(html.includes('id="references" role="doc-bibliography"'), 'Missing chapter bibliography.');
    assert(!html.includes('class="tutorial-references"'), 'Do not mix section reference lists with the chapter bibliography.');
    const citations = [...html.matchAll(/role="doc-noteref" data-citation="(\d+)"/g)].map(match => Number(match[1]));
    const entries = [...html.matchAll(/data-reference="(\d+)"/g)].map(match => Number(match[1]));
    assert(entries.length && citations.length, 'A bibliography must have body citations.');
    assert.deepEqual(entries, entries.map((_, index) => index + 1), 'Reference numbers must be consecutive.');
    assert.deepEqual([...new Set(citations)].sort((a,b) => a-b), entries, 'Every bibliographic entry must be cited.');
    assert.equal([...html.matchAll(/role="doc-backlink"/g)].length, citations.length, 'Every citation needs a return link.');
    assert(html.indexOf('id="references"') > html.indexOf(`id="${chapter.sections.at(-1).id}"`), 'References belong after the chapter text.');
  }
}
const chapter00 = pages.get('tutorials/chapter-00.html').html;
const chinesePaths = [...chapter00.matchAll(/<dd lang="zh-CN" translate="no" class="notranslate">/g)].length;
const englishPaths = [...chapter00.matchAll(/<dd lang="en" translate="no">/g)].length;
assert(chinesePaths >= 16 && chinesePaths === englishPaths, 'Chapter 00 needs paired Chinese and English settings paths.');
assert(chapter00.includes('data-tutorial-source="examples/tutorials/VocabularySparkModReferences.java"'), 'Missing author References example.');
assert(chapter00.includes('data-tutorial-copy hidden'), 'References copy button must progressively enhance the page.');
assert(!chapter00.includes('&#xA;') && !chapter00.includes('&#x70;'), 'Clipboard formatting entities leaked into the article.');
const toolsIndex = pages.get('tools/index.html')?.html;
assert(toolsIndex, 'Missing tools overview page.');
assert(home.includes('id="tools"'), 'Missing tools entry on the homepage.');
for (const tool of tools) {
  const file = `tools/${tool.slug}.html`;
  const html = pages.get(file)?.html;
  assert(html, 'Missing tool page: ' + tool.slug);
  assert(toolsIndex.includes(`data-tool-card="${tool.slug}"`), 'Tool missing from the tools index.');
  assert(html.includes('data-page="tool"'), 'Tool page must activate the tools navigation.');
  for (const script of tool.scripts) assert(html.includes(`src="../js/${script}.js"`), `Missing tool script ${script} in ${file}`);
}
assert.equal(pages.size,projects.length + 7 + categories.length + chapters.length + tools.length + projects.filter(p => p.javadoc).length + projects.filter(p => p.downloads).length,'Unexpected number of shared pages.');
console.log('Verified ' + pages.size + ' shared pages, ' + checkedLinks + ' local links, ' + Object.keys(dictionaries.en).length + ' bilingual translation keys and ' + projects.length + ' projects.');
