"use strict";

const kinds = {source: "Source", thermo: "Thermo data", eos: "EOS"};
const fileDescriptions = {
  source: "This TOML file contains bibliographic information about the peer-reviewed publication that the data come from.",
  eos: "This TOML file describes an equation of state and records its model parameters.",
  thermo: "This TOML file describes the thermodynamic data table submitted to the database."
};
let nextId = 0;

function element(tag, text, attributes = {}) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

function select(options) {
  const node = element("select");
  for (const [value, label] of options) node.append(element("option", label, {value}));
  return node;
}

function control(type, example, index = 0) {
  const hint = Array.isArray(example) ? example[index] ?? example[0] : example;
  const placeholder = hint == null || hint === "" ? "" : `e.g.: ${hint}`;
  if (type === "boolean" || type === "bool") {
    const input = select([["", placeholder || "None"], ["true", "True"], ["false", "False"]]);
    if (placeholder) input.classList.add("has-example");
    return input;
  }
  return type === "string" ? element("textarea", "", {rows: "1", placeholder})
    : element("input", "", {placeholder});
}

function helpTooltip(label, description, id) {
  const help = element("span", "", {class: "help"});
  const button = element("button", "?", {
    type: "button", "aria-label": `Help for ${label}`, "aria-describedby": id
  });
  button.addEventListener("click", event => event.stopPropagation());
  help.append(button, element("span", description, {id, role: "tooltip"}));
  return help;
}

function isWideField(label) {
  return /(?:^|[._\s])(?:notes|status)$/i.test(label);
}

function labeled(label, input, metadata = {}) {
  const wide = label === "authors" || isWideField(label);
  const field = element("div", "", {class: wide ? "field field-wide" : "field"});
  const captionGroup = element("div", "", {class: "field-caption"});
  input.id = `field-${++nextId}`;
  const caption = element("label", label, {for: input.id});
  if (metadata.required) {
    caption.append(element("span", " *", {class: "required", "aria-hidden": "true"}));
  }
  captionGroup.append(caption);
  if (metadata.unit && !["-", "—"].includes(metadata.unit)) {
    captionGroup.append(element("span", ` (${metadata.unit})`, {class: "unit"}));
  }
  if (metadata.description) {
    captionGroup.append(helpTooltip(label, metadata.description, `${input.id}-help`));
  }
  field.append(captionGroup, input);
  return field;
}

function quoted(value) {
  return JSON.stringify(value).replace(/\u007f/g, "\\u007f");
}

function scalar(value, type) {
  if (type === "string") return quoted(value);
  if (type === "boolean" || type === "bool") {
    if (value === "true" || value === "false") return value;
    throw new Error("Choose True or False.");
  }
  const numeric = value.trim();
  if (type === "integer") {
    if (!/^[+-]?\d+$/.test(numeric)) throw new Error("Enter a whole number.");
    const integer = BigInt(numeric);
    if (integer < -(2n ** 63n) || integer >= 2n ** 63n) {
      throw new Error("Enter a signed 64-bit integer.");
    }
    return String(integer);
  }
  if (!/^[+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(numeric) ||
      !Number.isFinite(Number(numeric))) {
    throw new Error("Enter a finite number, such as 1.5 or 2e-3.");
  }
  // Preserve the entered precision while removing leading zeros prohibited by TOML.
  const normalized = numeric.replace(/^([+-]?)0+(?=\d)/, "$1");
  return /[.e]/i.test(normalized) ? normalized : `${normalized}.0`;
}

function readControl(input, type, required) {
  input.setCustomValidity("");
  if (!input.value.trim()) {
    if (!required) return undefined;
    input.setCustomValidity("This field is required.");
    throw input;
  }
  try {
    return scalar(input.value, type);
  } catch (error) {
    input.setCustomValidity(error.message);
    throw input;
  }
}

function definedField(path, definition) {
  const label = path.split(".").at(-1);
  const example = definition.example;
  const showList = Array.isArray(example) && !definition.allow_list;
  const hint = showList ? `[${example.map(quoted).join(", ")}]` : example;
  const first = control(definition.type, hint);
  if (showList && first.tagName === "TEXTAREA") first.rows = 4;
  if (definition.required) first.setAttribute("aria-required", "true");
  const field = labeled(label, first, definition);
  const inputs = [first];
  const list = element("input", "", {type: "checkbox"});
  if (definition.allow_list) {
    const toggle = element("label", "", {class: "list-toggle"});
    toggle.append(list, "Multiple values");
    const extra = element("div");
    const add = element("button", "Add value", {type: "button", hidden: ""});
    list.addEventListener("change", () => { extra.hidden = add.hidden = !list.checked; });
    add.addEventListener("click", () => {
      const input = control(definition.type, definition.example, inputs.length);
      const row = element("div", "", {class: "row"});
      const remove = element("button", "Remove", {type: "button"});
      remove.addEventListener("click", () => {
        inputs.splice(inputs.indexOf(input), 1);
        row.remove();
        add.focus();
      });
      row.append(labeled(`Additional ${label}`, input), remove);
      extra.append(row);
      inputs.push(input);
      input.focus();
    });
    extra.hidden = true;
    field.append(toggle, extra, add);
  }
  return {path, field, input: first, read() {
    const active = list.checked ? inputs : [first];
    if (!definition.required && active.every(input => !input.value.trim())) return undefined;
    const values = active.map(input => readControl(input, definition.type, true));
    return list.checked ? `[${values.join(", ")}]` : values[0];
  }};
}

function expandable(section, names, readFields) {
  const container = element("div");
  const rows = element("div");
  const add = element("button", "Add field", {type: "button"});
  add.addEventListener("click", () => {
    const row = element("div", "", {class: "row"});
    const name = select([["", "Choose a field"], ...names.map(key => [key, key])]);
    const type = select([["string", "Text"], ["float", "Number"], ["integer", "Integer"],
      ["boolean", "Boolean"], ["array", "List"]]);
    type.value = section === "parameters" ? "float" : "string";
    let value;
    let valueField;
    function updateValue() {
      value = control(type.value === "array" ? "string" : type.value);
      valueField?.remove();
      valueField = labeled(type.value === "array" ? "List (e.g. [1, 2])" : "Value", value);
      valueField.classList.toggle("field-wide", isWideField(name.value));
      row.insertBefore(valueField, remove);
    }
    const remove = element("button", "Remove", {type: "button"});
    const entry = {
      section,
      get path() { return `${section}.${name.value}`; },
      read() {
        name.setCustomValidity("");
        if (!name.value) {
          if (!value.value.trim()) return undefined;
          name.setCustomValidity("Choose a field name.");
          throw name;
        }
        if (type.value !== "array") return readControl(value, type.value, type.value !== "boolean");
        value.setCustomValidity("");
        try {
          const items = JSON.parse(value.value);
          if (!Array.isArray(items) || items.some(item =>
            !["string", "number", "boolean"].includes(typeof item) ||
            (typeof item === "number" && (!Number.isFinite(item) ||
              (Number.isInteger(item) && !Number.isSafeInteger(item)))))) throw new Error();
          return `[${items.map(item => typeof item === "string" ? quoted(item) : String(item)).join(", ")}]`;
        } catch {
          value.setCustomValidity('Enter a list of text, numbers, or booleans, such as [1, 2] or ["a", "b"].');
          throw value;
        }
      },
      name,
    };
    remove.addEventListener("click", () => {
      readFields.splice(readFields.indexOf(entry), 1);
      row.remove();
      add.focus();
    });
    type.addEventListener("change", updateValue);
    name.addEventListener("change", () => {
      valueField.classList.toggle("field-wide", isWideField(name.value));
    });
    row.append(labeled("Field name", name), labeled("Value type", type), remove);
    updateValue();
    rows.append(row);
    readFields.push(entry);
    name.focus();
  });
  container.append(rows, add);
  return container;
}

function serialize(fields, sectionDefinitions = {}) {
  const values = new Map();
  for (const entry of fields) {
    const value = entry.read();
    if (value === undefined) continue;
    const path = entry.path;
    if ([...values.keys()].some(key => key === path || key.startsWith(`${path}.`) ||
        path.startsWith(`${key}.`))) {
      entry.name.setCustomValidity("Choose a field that does not duplicate or overlap another field.");
      throw entry.name;
    }
    values.set(path, {value, section: entry.section});
  }
  const tables = new Map([["", []]]);
  for (const [path, {value, section: declaredSection}] of values) {
    // A dotted allowed name belongs to its declaring section, e.g. [columns].
    const section = declaredSection ?? path.split(".").slice(0, -1).join(".");
    const key = path.slice(section ? section.length + 1 : 0);
    if (!tables.has(section)) tables.set(section, []);
    tables.get(section).push(`${tomlKey(key)} = ${value}`);
  }
  return [...tables].filter(([, lines]) => lines.length).map(([section, lines]) => {
    if (!section) return lines.join("\n");
    const description = sectionDefinitions[section]?.description;
    return [`[${tomlKey(section)}]`, ...(description ? commentLines(description) : []), ...lines].join("\n");
  }).join("\n\n") + "\n";
}

function tomlKey(path) {
  return path.split(".").map(part => /^[a-zA-Z0-9_-]+$/.test(part) ? part : quoted(part)).join(".");
}

function commentLines(text) {
  return text.split(/[\r\n]+/).map(line => `# ${line}`);
}

function normalizeDOI(value) {
  let doi = value.trim().replace(/^doi:\s*/i, "");
  if (/^https?:\/\/(?:dx\.)?doi\.org\//i.test(doi)) {
    try {
      doi = decodeURIComponent(new URL(doi).pathname.slice(1));
    } catch {
      return "";
    }
  }
  return /^10\.\d{4,9}\/\S+$/i.test(doi) ? doi : "";
}

function crossrefFields(work) {
  const parts = date => date?.["date-parts"]?.[0] || [];
  const fullDate = date => parts(date).length === 3
    ? parts(date).map(n => String(n).padStart(2, "0")).join("-") : "";
  const dates = [work.published, work.issued, work["published-online"], work["published-print"]];
  const year = dates.map(date => parts(date)[0]).find(Boolean);
  const authors = work.author || [];
  const names = authors.map(a => a.name || [a.given, a.family, a.suffix].filter(Boolean).join(" ")).filter(Boolean);
  const surnames = authors.map(a => a.family || a.name || a.given).filter(Boolean);
  const lead = surnames.length > 2 ? surnames[0] + " et al." : surnames.join(" & ");
  const id = surnames.slice(0, surnames.length === 2 ? 2 : 1).join("")
    .normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "");
  const numeric = value => /^\d+(?:\.\d+)?$/.test(value) ? value : "";
  const supplement = work.relation?.["is-supplemented-by"]?.find(item =>
    item["id-type"] === "doi" || /^https?:\/\//i.test(item.id));
  return {
    source_id: id && year ? id + year : "",
    citation: lead && year ? `${lead} (${year})` : "",
    year,
    date: dates.filter(date => parts(date)[0] === year).map(fullDate).find(Boolean),
    title: work.title?.[0],
    authors: names.length ? `[${names.map(quoted).join(", ")}]` : "",
    journal: work["container-title"]?.[0],
    volume: numeric(work.volume),
    issue: numeric(work.issue),
    article_number: work["article-number"],
    pages: work.page,
    doi: "https://doi.org/" + work.DOI,
    publisher_url: work.resource?.primary?.URL,
    supplement_url: supplement?.["id-type"] === "doi" ? "https://doi.org/" + supplement.id : supplement?.id,
    received: fullDate(work.received),
    accepted: fullDate(work.accepted),
    pmid: work.PMID
  };
}

function doiLookup(fields, onSuccess) {
  const box = element("div", "", {class: "doi-lookup"});
  const label = element("label", "Auto-fetch from DOI", {for: "lookup-doi"});
  const input = element("input", "", {id: "lookup-doi", placeholder: "e.g.: 10.1016/j.icarus.2018.05.005"});
  const button = element("button", "Fetch metadata", {type: "button"});
  const status = element("div", "", {role: "status"});
  box.append(label, input, button, status);
  const imported = new Map();
  input.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();
      button.click();
    }
  });
  input.addEventListener("input", () => { status.textContent = ""; });
  button.addEventListener("click", async () => {
    status.className = "error";
    const doi = normalizeDOI(input.value);
    if (!doi) {
      status.textContent = "Failed. Enter a DOI or doi.org URL.";
      return;
    }
    input.readOnly = button.disabled = true;
    status.className = "";
    status.textContent = "Fetching from Crossref…";
    const url = "https://api.crossref.org/works/" + doi.split("/").map(encodeURIComponent).join("/");
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15000);
    const options = {signal: controller.signal, referrerPolicy: "no-referrer"};
    try {
      const response = await fetch(url, options);
      if (!response.ok) {
        status.textContent = response.status === 404 ? "Failed. DOI not found in Crossref."
          : "Failed. Crossref is unavailable. Try again later.";
        status.className = "error";
        return;
      }
      const {message} = await response.json();
      if (message?.DOI?.toLowerCase() !== doi.toLowerCase()) throw new Error("DOI mismatch");
      const values = crossrefFields(message);
      // A missing BibTeX export should not prevent importing the bibliographic fields.
      try {
        const bib = await fetch(url + "/transform/application/x-bibtex", options);
        const text = bib.ok ? (await bib.text()).trim() : "";
        if (text.startsWith("@")) values.bibtex = text;
      } catch {
        // Keep the JSON metadata if the second request times out.
      }
      let preserved = 0;
      for (const {path, input: field} of fields) {
        if (!Object.hasOwn(values, path) && !imported.has(path)) continue;
        if (field.value.trim() && field.value !== imported.get(path)) {
          preserved++;
          continue;
        }
        field.value = values[path] ?? "";
        field.setCustomValidity("");
        imported.set(path, field.value);
      }
      onSuccess();
      status.className = "success";
      status.textContent = "Success. Review the imported fields." +
        (preserved ? " Existing entries were preserved." : "") +
        (values.bibtex ? "" : " BibTeX unavailable.");
    } catch {
      status.className = "error";
      status.textContent = "Failed. Check the DOI and your connection, or fill in the form manually.";
    } finally {
      clearTimeout(timeout);
      input.readOnly = button.disabled = false;
    }
  });
  return box;
}

const repository = "PEARL-Database/pearl-database";
let directoryRequest;
let directoryExpires = 0;

// Share one short-lived snapshot across tabs, including concurrent DOI updates.
function sourceDirectories() {
  if (!directoryRequest || Date.now() >= directoryExpires) {
    doiRequests.clear();
    directoryExpires = Date.now() + 60000;
    directoryRequest = fetch(`https://api.github.com/repos/${repository}/contents/data?ref=main`, {
      referrerPolicy: "no-referrer", cache: "no-cache", signal: AbortSignal.timeout(10000)
    }).then(async response => {
      if (!response.ok) throw new Error("GitHub request failed");
      const entries = await response.json();
      // The Contents API caps directory listings at 1,000 entries.
      if (!Array.isArray(entries) || !entries.length || entries.length >= 1000) {
        throw new Error("Incomplete directory listing");
      }
      return new Map(entries.filter(entry => entry.type === "dir")
        .map(entry => [entry.name.toLowerCase(), entry.name]));
    }).catch(error => {
      directoryRequest = undefined;
      throw error;
    });
  }
  return directoryRequest;
}

const doiRequests = new Map();

function publicationDOI(id) {
  if (!doiRequests.has(id)) {
    const url = `https://raw.githubusercontent.com/${repository}/main/data/${id}/${id}_source.toml`;
    const request = fetch(url, {
      referrerPolicy: "no-referrer", cache: "no-cache", signal: AbortSignal.timeout(10000)
    }).then(async response => {
      if (!response.ok) throw new Error("Source unavailable");
      // Only read the root DOI. A [zenodo] table may contain a separate DOI.
      for (const line of (await response.text()).split(/\r?\n/)) {
        if (/^\s*\[/.test(line)) break;
        const match = line.match(/^\s*doi\s*=\s*(["'])(.*?)\1\s*(?:#.*)?$/);
        if (match) return normalizeDOI(match[2]).toLowerCase();
      }
      return "";
    }).catch(error => {
      doiRequests.delete(id);
      throw error;
    });
    doiRequests.set(id, request);
  }
  return doiRequests.get(id);
}

function availableSourceId(id, folders) {
  const base = id.replace(/(\d{4})[a-z]+$/i, "$1");
  for (let n = 1; ; n++) {
    let suffix = "";
    for (let i = n; i > 0; i = Math.floor((i - 1) / 26)) {
      suffix = String.fromCharCode(97 + (i - 1) % 26) + suffix;
    }
    const candidate = base + suffix;
    if (!folders.has(candidate.toLowerCase())) return candidate;
  }
}

function watchSourceId(field, doiInput) {
  const input = field.input;
  const status = element("div", "", {id: input.id + "-check", role: "status", class: "id-check"});
  input.setAttribute("aria-describedby", status.id);
  field.field.append(status);
  let timer;
  let revision = 0;
  function check() {
    const current = ++revision;
    clearTimeout(timer);
    status.className = "id-check";
    status.replaceChildren();
    const id = input.value.trim();
    if (!id) return;
    if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
      status.textContent = "Use letters, numbers, underscores or hyphens for the source ID.";
      return;
    }
    timer = setTimeout(async () => {
      status.textContent = "Checking GitHub…";
      try {
        const folders = await sourceDirectories();
        if (current !== revision) return;
        const match = folders.get(id.toLowerCase());
        if (!match) {
          status.classList.add("success");
          status.textContent = "Source ID available for a new entry.";
          return;
        }
        status.classList.add("collision");
        const link = element("a", match, {
          href: `https://github.com/${repository}/tree/main/data/${encodeURIComponent(match)}`,
          target: "_blank", rel: "noopener noreferrer"
        });
        status.replaceChildren("Source ID ", link, " already exists. ");
        const doi = normalizeDOI(doiInput.value).toLowerCase();
        if (!doi) {
          status.append("Enter a valid publication DOI in Source to check for a match.");
          return;
        }
        status.append("Comparing DOIs…");
        let existing;
        try {
          existing = await publicationDOI(match);
        } catch {
          if (current !== revision) return;
          const retry = element("button", "Retry", {type: "button"});
          retry.addEventListener("click", check);
          status.replaceChildren("Source ID ", link, " exists. Could not retrieve its DOI. ", retry);
          return;
        }
        if (current !== revision) return;
        status.replaceChildren("Source ID ", link, " already exists. ");
        if (!existing) {
          status.append("No usable publication DOI was found for this entry.");
        } else if (existing === doi) {
          status.append("The DOI matches the same paper.");
        } else {
          status.append("The DOI belongs to a different paper. Suggested source ID: ",
            element("strong", availableSourceId(match, folders)));
        }
      } catch {
        if (current !== revision) return;
        const retry = element("button", "Retry", {type: "button"});
        retry.addEventListener("click", check);
        status.replaceChildren("Could not verify this ID on GitHub. ", retry);
      }
    }, 450);
  }
  input.addEventListener("input", check);
  doiInput.addEventListener("input", check);
}

function buildForm(kind, schema, sourceIds) {
  const form = element("form");
  form.noValidate = true;
  const fields = [];
  const dynamicFields = [];
  const timestamp = element("input", "", {type: "checkbox"});
  const addCreator = element("input", "", {type: "checkbox"});
  const creator = element("input", "", {type: "text", "aria-label": "Creator name", disabled: ""});
  addCreator.addEventListener("change", () => { creator.disabled = !addCreator.checked; });
  const metadata = element("div", "", {class: "file-options"});
  for (const [text, checkbox] of [["Add timestamp", timestamp], ["Add creator", addCreator]]) {
    const label = element("label");
    label.append(checkbox, text);
    metadata.append(label);
  }
  metadata.append(creator);
  form.append(element("p", fileDescriptions[kind]));
  let fetchedAt;
  if (kind === "source") {
    form.append(doiLookup(fields, () => {
      timestamp.checked = true;
      fetchedAt = new Date();
      sourceIds.source.dispatchEvent(new Event("input"));
    }));
    timestamp.addEventListener("change", () => { fetchedAt = undefined; });
  }
  form.append(metadata);

  const fileLabel = kind === "source" ? null : element("input", "", {
    type: "text", placeholder: "hcpfe", "aria-required": "true"
  });
  const groups = new Map();
  function group(section) {
    if (!groups.has(section)) {
      const details = element("details");
      const label = section[0].toUpperCase() + section.slice(1).replaceAll("_", " ");
      const summary = element("summary", label);
      const definition = schema.sections?.[section];
      const names = Object.keys(schema.fields)
        .filter(path => section === "additional_details"
          ? !path.includes(".") && !schema.fields[path].required
          : path.startsWith(`${section}.`))
        .map(path => section === "additional_details" ? path : path.slice(section.length + 1));
      const description = definition?.description ||
        [...new Set([...names, ...(definition?.allowed_names || [])])].join(", ");
      if (description) summary.append(helpTooltip(label, description, `section-help-${++nextId}`));
      const content = element("div", "", {class: "section-content"});
      details.append(summary, content);
      groups.set(section, {details, content});
    }
    return groups.get(section);
  }
  const optionalRoot = group("additional_details");
  optionalRoot.details.hidden = true;

  for (const [path, definition] of Object.entries(schema.fields)) {
    const section = path.split(".").slice(0, -1).join(".");
    const container = section ? group(section).content : definition.required ? form : optionalRoot.content;
    const field = definedField(path, definition);
    fields.push(field);
    if (kind === "source" && path === "doi") sourceIds.doi = field.input;
    container.append(field.field);
    if (definition.required && section) group(section).details.open = true;
    if (!section && !definition.required) optionalRoot.details.hidden = false;
    if (path === "source_id") {
      sourceIds[kind] = field.input;
      sourceIds.fields.push(field);
    }
    if (path === "source_id" && fileLabel) {
      const labelField = labeled("File label", fileLabel, {required: true});
      const hint = element("div", "Use fewer than 15 characters if possible. Spaces and underscores are excluded.", {
        class: "hint", id: `${fileLabel.id}-hint`
      });
      fileLabel.setAttribute("aria-describedby", hint.id);
      labelField.append(hint);
      container.append(labelField);
    }
  }
  for (const [section, definition] of Object.entries(schema.sections || {})) {
    const container = group(section).content;
    const names = definition.allowed_names?.filter(name => !Object.hasOwn(schema.fields, `${section}.${name}`));
    if (names?.length) container.append(expandable(section, names, dynamicFields));
  }
  for (const {details} of groups.values()) form.append(details);

  const actions = element("div", "", {class: "actions"});
  const status = element("p", "", {role: "status"});
  actions.append(element("button", "Generate and download", {type: "submit"}), status);
  form.append(actions);
  form.addEventListener("submit", event => {
    event.preventDefault();
    status.textContent = "";
    let contents;
    try {
      contents = serialize([...fields, ...dynamicFields], schema.sections);
      if (fileLabel) {
        fileLabel.setCustomValidity("");
        if (!fileLabel.value || /[_\s<>:"/\\|?*\x00-\x1f\x7f]/u.test(fileLabel.value)) {
          fileLabel.setCustomValidity("Enter a file label without spaces, underscores, or filename separators.");
          throw fileLabel;
        }
      }
      if (addCreator.checked) readControl(creator, "string", true);
      const header = [];
      if (timestamp.checked) header.push(`# Timestamp: ${(fetchedAt ?? new Date()).toISOString()}`);
      if (addCreator.checked) header.push(...commentLines(`Creator: ${creator.value.trim()}`));
      if (header.length) contents = `${header.join("\n")}\n\n${contents}`;
    } catch (input) {
      if (!(input instanceof HTMLElement)) throw input;
      const section = input.closest("details");
      if (section) section.open = true;
      status.textContent = "Check the highlighted field.";
      status.className = "error";
      input.focus();
      input.reportValidity();
      return;
    }
    const sourceField = fields.find(field => field.path === "source_id");
    const source = sourceField?.input.value.trim()
      .replace(/[^a-zA-Z0-9_-]+/g, "_");
    const url = URL.createObjectURL(new Blob([contents], {type: "application/toml"}));
    const label = fileLabel ? `_${fileLabel.value}` : "";
    const link = element("a", "", {href: url, download: `${source || "submission"}${label}_${kind}.toml`});
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.className = "";
    status.textContent = "Download started.";
  });
  return form;
}

function load() {
  const status = document.querySelector("#load-status");
  try {
    const schemas = JSON.parse(document.querySelector("#form-schemas").textContent);
    const tabs = document.querySelector("#tabs");
    const panels = document.querySelector("#panels");
    const sourceIds = {fields: []};
    const entries = Object.entries(kinds).map(([kind, label]) => {
      const tab = element("button", label, {type: "button", role: "tab", id: `tab-${kind}`,
        "aria-controls": `panel-${kind}`});
      const panel = element("section", "", {role: "tabpanel", id: `panel-${kind}`,
        "aria-labelledby": tab.id});
      panel.append(buildForm(kind, schemas[kind], sourceIds));
      return {tab, panel};
    });
    for (const field of sourceIds.fields) watchSourceId(field, sourceIds.doi);
    sourceIds.source.addEventListener("input", () => {
      for (const target of [sourceIds.eos, sourceIds.thermo]) {
        target.value = sourceIds.source.value;
        target.setCustomValidity("");
        target.dispatchEvent(new Event("input"));
      }
    });
    function activate(index, focus = false) {
      entries.forEach(({tab, panel}, i) => {
        tab.setAttribute("aria-selected", String(i === index));
        tab.tabIndex = i === index ? 0 : -1;
        panel.hidden = i !== index;
      });
      if (focus) entries[index].tab.focus();
    }
    entries.forEach(({tab, panel}, index) => {
      tab.addEventListener("click", () => activate(index));
      tab.addEventListener("keydown", event => {
        const targets = {
          ArrowLeft: (index + entries.length - 1) % entries.length,
          ArrowRight: (index + 1) % entries.length,
          Home: 0,
          End: entries.length - 1,
        };
        if (!Object.hasOwn(targets, event.key)) return;
        event.preventDefault();
        activate(targets[event.key], true);
      });
      tabs.append(tab);
      panels.append(panel);
    });
    activate(0);
    status.remove();
  } catch (error) {
    status.className = "error";
    status.textContent = "The forms could not be loaded. Reload the page to try again.";
    console.error(error);
  }
}

load();
