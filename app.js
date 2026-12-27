(function () {
  "use strict";

  const { OPERATIONS, detectMagic, getOperationById } = window.CyberChefOps;

  /* ---------- Application State ---------- */
  const state = {
    recipe: [], // [{ uid, opId, args: {}, disabled: false, breakpoint: false }]
    stepCursor: null, // null = full run; number = execute up to index (inclusive)
    autoBake: true,
    collapsedCategories: new Set(),
    searchQuery: "",
    lastBakeRunId: 0
  };

  let uidCounter = 1;
  let dragSource = null; // { type: "op", opId } | { type: "step", index }
  let bakeTimer = null;

  /* ---------- DOM Elements ---------- */
  const els = {
    opsSearch: document.getElementById("ops-search"),
    opsList: document.getElementById("ops-list"),
    opsCount: document.getElementById("ops-count"),
    recipeDropzone: document.getElementById("recipe-dropzone"),
    recipeEmpty: document.getElementById("recipe-empty"),
    recipeCount: document.getElementById("recipe-count"),
    btnBake: document.getElementById("btn-bake"),
    btnStep: document.getElementById("btn-step"),
    btnClearRecipe: document.getElementById("btn-clear-recipe"),
    chkAutobake: document.getElementById("chk-autobake"),
    inputText: document.getElementById("input-text"),
    inputDropzone: document.getElementById("input-dropzone"),
    inputStats: document.getElementById("input-stats"),
    fileInput: document.getElementById("file-input"),
    btnClearInput: document.getElementById("btn-clear-input"),
    outputText: document.getElementById("output-text"),
    outputStats: document.getElementById("output-stats"),
    bakeTime: document.getElementById("bake-time"),
    btnToInput: document.getElementById("btn-to-input"),
    btnCopyOutput: document.getElementById("btn-copy-output"),
    btnSaveOutput: document.getElementById("btn-save-output"),
    magicBar: document.getElementById("magic-bar"),
    magicSuggestions: document.getElementById("magic-suggestions"),
    errorBanner: document.getElementById("error-banner"),
    btnSample: document.getElementById("btn-sample"),
    btnShare: document.getElementById("btn-share"),
    btnExportRecipe: document.getElementById("btn-export-recipe"),
    btnImportRecipe: document.getElementById("btn-import-recipe"),
    btnTheme: document.getElementById("btn-theme"),
    recipeModal: document.getElementById("recipe-modal"),
    modalTitle: document.getElementById("modal-title"),
    modalJson: document.getElementById("modal-json"),
    modalError: document.getElementById("modal-error"),
    modalConfirm: document.getElementById("modal-confirm"),
    toast: document.getElementById("toast")
  };

  /* ---------- Helpers ---------- */
  function showToast(message) {
    els.toast.textContent = message;
    els.toast.classList.remove("hidden");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => els.toast.classList.add("hidden"), 2200);
  }

  function formatStats(text) {
    const bytes = new TextEncoder().encode(text).length;
    const lines = text ? text.split("\n").length : 0;
    return `${text.length.toLocaleString()} chars · ${bytes.toLocaleString()} bytes · ${lines.toLocaleString()} lines`;
  }

  function createStep(opId, customArgs = {}) {
    const op = getOperationById(opId);
    if (!op) return null;
    const args = {};
    for (const def of op.args || []) {
      args[def.key] = customArgs[def.key] !== undefined ? customArgs[def.key] : def.default;
    }
    return {
      uid: `step_${uidCounter++}`,
      opId: op.id,
      args,
      disabled: false,
      breakpoint: false
    };
  }

  /* ---------- Render Operations Sidebar ---------- */
  function renderOperations() {
    const q = state.searchQuery.trim().toLowerCase();
    const filtered = OPERATIONS.filter((op) => {
      if (!q) return true;
      return (
        op.name.toLowerCase().includes(q) ||
        op.category.toLowerCase().includes(q) ||
        op.description.toLowerCase().includes(q)
      );
    });

    els.opsCount.textContent = String(filtered.length);
    els.opsList.innerHTML = "";

    const byCategory = new Map();
    for (const op of filtered) {
      if (!byCategory.has(op.category)) byCategory.set(op.category, []);
      byCategory.get(op.category).push(op);
    }

    for (const [category, ops] of byCategory.entries()) {
      const catEl = document.createElement("div");
      const collapsed = !q && state.collapsedCategories.has(category);
      catEl.className = "op-category" + (collapsed ? " collapsed" : "");

      const header = document.createElement("button");
      header.type = "button";
      header.className = "op-category-header";
      header.innerHTML = `<span>${category}</span><span>${collapsed ? "▸" : "▾"} ${ops.length}</span>`;
      header.addEventListener("click", () => {
        if (state.collapsedCategories.has(category)) {
          state.collapsedCategories.delete(category);
        } else {
          state.collapsedCategories.add(category);
        }
        renderOperations();
      });

      const itemsEl = document.createElement("div");
      itemsEl.className = "op-category-items";

      for (const op of ops) {
        const item = document.createElement("div");
        item.className = "op-item";
        item.draggable = true;
        item.title = op.description;
        item.innerHTML = `<span class="op-item-name">${op.name}</span><span class="op-item-add">+</span>`;

        item.addEventListener("click", () => addOperationToRecipe(op.id));
        item.addEventListener("dragstart", (e) => {
          dragSource = { type: "op", opId: op.id };
          e.dataTransfer.effectAllowed = "copy";
          e.dataTransfer.setData("text/plain", op.id);
        });
        item.addEventListener("dragend", () => {
          dragSource = null;
          els.recipeDropzone.classList.remove("drag-over");
        });

        itemsEl.appendChild(item);
      }

      catEl.appendChild(header);
      catEl.appendChild(itemsEl);
      els.opsList.appendChild(catEl);
    }
  }

  /* ---------- Render Recipe ---------- */
  function renderRecipe(errorStepIndex = -1) {
    els.recipeCount.textContent = `${state.recipe.length} ${state.recipe.length === 1 ? "step" : "steps"}`;

    // Remove existing step cards while preserving the empty state element
    Array.from(els.recipeDropzone.querySelectorAll(".recipe-step")).forEach((n) => n.remove());
    els.recipeEmpty.classList.toggle("hidden", state.recipe.length > 0);

    state.recipe.forEach((step, idx) => {
      const op = getOperationById(step.opId);
      if (!op) return;

      const card = document.createElement("div");
      card.className = "recipe-step";
      if (step.disabled) card.classList.add("disabled");
      if (step.breakpoint) card.classList.add("breakpoint");
      if (state.stepCursor === idx) card.classList.add("active-step");
      if (errorStepIndex === idx) card.classList.add("step-error");
      card.draggable = true;
      card.dataset.index = String(idx);

      card.addEventListener("dragstart", (e) => {
        if (e.target.closest("input, select, button")) {
          e.preventDefault();
          return;
        }
        dragSource = { type: "step", index: idx };
        card.classList.add("dragging");
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", String(idx));
      });

      card.addEventListener("dragend", () => {
        dragSource = null;
        card.classList.remove("dragging");
        els.recipeDropzone.classList.remove("drag-over");
      });

      card.addEventListener("dragover", (e) => {
        e.preventDefault();
      });

      card.addEventListener("drop", (e) => {
        e.preventDefault();
        e.stopPropagation();
        els.recipeDropzone.classList.remove("drag-over");
        if (!dragSource) return;

        if (dragSource.type === "op") {
          addOperationToRecipe(dragSource.opId, idx);
        } else if (dragSource.type === "step" && dragSource.index !== idx) {
          const [moved] = state.recipe.splice(dragSource.index, 1);
          state.recipe.splice(idx, 0, moved);
          state.stepCursor = null;
          renderRecipe();
          scheduleBake();
        }
      });

      // Header
      const header = document.createElement("div");
      header.className = "step-header";
      header.title = op.description;

      const title = document.createElement("div");
      title.className = "step-title";
      title.innerHTML = `<span class="step-index">#${idx + 1}</span><span>${op.name}</span>`;

      const actions = document.createElement("div");
      actions.className = "step-actions";

      const btnUp = makeStepBtn("↑", "Move up", () => {
        if (idx === 0) return;
        [state.recipe[idx - 1], state.recipe[idx]] = [state.recipe[idx], state.recipe[idx - 1]];
        state.stepCursor = null;
        renderRecipe();
        scheduleBake();
      });

      const btnDown = makeStepBtn("↓", "Move down", () => {
        if (idx === state.recipe.length - 1) return;
        [state.recipe[idx + 1], state.recipe[idx]] = [state.recipe[idx], state.recipe[idx + 1]];
        state.stepCursor = null;
        renderRecipe();
        scheduleBake();
      });

      const btnBreak = makeStepBtn("●", "Toggle breakpoint (stop before this step)", () => {
        step.breakpoint = !step.breakpoint;
        state.stepCursor = null;
        renderRecipe();
        scheduleBake();
      }, step.breakpoint ? "active" : "");

      const btnDisable = makeStepBtn(step.disabled ? "⊘" : "✓", "Enable / disable step", () => {
        step.disabled = !step.disabled;
        renderRecipe();
        scheduleBake();
      }, step.disabled ? "disabled-active" : "");

      const btnRemove = makeStepBtn("✕", "Remove operation", () => {
        state.recipe.splice(idx, 1);
        state.stepCursor = null;
        renderRecipe();
        scheduleBake();
      });

      actions.append(btnUp, btnDown, btnBreak, btnDisable, btnRemove);
      header.append(title, actions);
      card.appendChild(header);

      // Arguments
      if (op.args && op.args.length > 0) {
        const argsWrap = document.createElement("div");
        argsWrap.className = "step-args";

        for (const def of op.args) {
          const row = document.createElement("label");
          row.className = "arg-row" + (def.type === "boolean" ? " arg-row-inline" : "");

          const lbl = document.createElement("span");
          lbl.className = "arg-label";
          lbl.textContent = def.label;

          let control;
          if (def.type === "boolean") {
            control = document.createElement("input");
            control.type = "checkbox";
            control.checked = Boolean(step.args[def.key]);
            control.addEventListener("change", () => {
              step.args[def.key] = control.checked;
              scheduleBake();
            });
          } else if (def.type === "select") {
            control = document.createElement("select");
            control.className = "arg-select";
            for (const opt of def.options) {
              const o = document.createElement("option");
              o.value = opt;
              o.textContent = opt;
              if (step.args[def.key] === opt) o.selected = true;
              control.appendChild(o);
            }
            control.addEventListener("change", () => {
              step.args[def.key] = control.value;
              scheduleBake();
            });
          } else {
            control = document.createElement("input");
            control.className = "arg-input";
            control.type = def.type === "number" ? "number" : "text";
            control.value = step.args[def.key] ?? "";
            control.addEventListener("input", () => {
              step.args[def.key] = def.type === "number" ? Number(control.value) : control.value;
              scheduleBake();
            });
          }

          row.append(lbl, control);
          argsWrap.appendChild(row);
        }

        card.appendChild(argsWrap);
      }

      els.recipeDropzone.appendChild(card);
    });
  }

  function makeStepBtn(label, title, onClick, extraClass = "") {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "step-btn" + (extraClass ? " " + extraClass : "");
    b.textContent = label;
    b.title = title;
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      onClick();
    });
    return b;
  }

  function addOperationToRecipe(opId, insertAt = null) {
    const step = createStep(opId);
    if (!step) return;
    if (insertAt === null) {
      state.recipe.push(step);
    } else {
      state.recipe.splice(insertAt, 0, step);
    }
    state.stepCursor = null;
    renderRecipe();
    scheduleBake();
  }

  /* ---------- Baking Pipeline ---------- */
  function scheduleBake() {
    updateMagic();
    if (!state.autoBake) return;
    clearTimeout(bakeTimer);
    bakeTimer = setTimeout(() => bake(), 80);
  }

  async function bake() {
    const runId = ++state.lastBakeRunId;
    const t0 = performance.now();
    let current = els.inputText.value;
    els.inputStats.textContent = formatStats(current);
    els.errorBanner.classList.add("hidden");
    els.errorBanner.textContent = "";

    let errorStepIdx = -1;
    let errorMsg = null;

    const maxIdx = state.stepCursor !== null
      ? Math.min(state.stepCursor, state.recipe.length - 1)
      : state.recipe.length - 1;

    for (let i = 0; i <= maxIdx; i++) {
      const step = state.recipe[i];
      if (step.breakpoint && state.stepCursor === null) {
        break;
      }
      if (step.disabled) continue;

      const op = getOperationById(step.opId);
      if (!op) continue;

      try {
        const res = await op.run(current, step.args);
        if (runId !== state.lastBakeRunId) return; // superseded by newer bake
        current = res === undefined || res === null ? "" : String(res);
      } catch (err) {
        if (runId !== state.lastBakeRunId) return;
        errorStepIdx = i;
        errorMsg = `Step #${i + 1} (${op.name}): ${err && err.message ? err.message : String(err)}`;
        break;
      }
    }

    const elapsed = performance.now() - t0;
    els.bakeTime.textContent = `${elapsed < 1 ? "<1" : Math.round(elapsed)} ms`;

    if (errorMsg) {
      els.errorBanner.textContent = errorMsg;
      els.errorBanner.classList.remove("hidden");
      renderRecipe(errorStepIdx);
    } else {
      els.outputText.value = current;
      els.outputStats.textContent = formatStats(current);
      // Clear any previous step error highlight
      if (els.recipeDropzone.querySelector(".step-error")) {
        renderRecipe(-1);
      }
    }
  }

  /* ---------- Magic Auto-Detect ---------- */
  function updateMagic() {
    const hints = state.recipe.length === 0 ? detectMagic(els.inputText.value) : [];
    if (!hints.length) {
      els.magicBar.classList.add("hidden");
      els.magicSuggestions.innerHTML = "";
      return;
    }
    els.magicSuggestions.innerHTML = "";
    for (const h of hints) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "magic-chip";
      btn.textContent = `+ ${h.label}`;
      btn.addEventListener("click", () => addOperationToRecipe(h.opId));
      els.magicSuggestions.appendChild(btn);
    }
    els.magicBar.classList.remove("hidden");
  }

  /* ---------- Share / Import / Export ---------- */
  function serializeRecipe() {
    return state.recipe.map(({ opId, args, disabled, breakpoint }) => ({
      opId,
      args,
      ...(disabled ? { disabled: true } : {}),
      ...(breakpoint ? { breakpoint: true } : {})
    }));
  }

  function loadRecipeFromArray(arr) {
    if (!Array.isArray(arr)) throw new Error("Recipe JSON must be an array.");
    const next = [];
    for (const item of arr) {
      if (!item || typeof item.opId !== "string") {
        throw new Error("Each step must have a string 'opId'.");
      }
      const step = createStep(item.opId, item.args || {});
      if (!step) throw new Error(`Unknown operation: '${item.opId}'`);
      step.disabled = Boolean(item.disabled);
      step.breakpoint = Boolean(item.breakpoint);
      next.push(step);
    }
    state.recipe = next;
    state.stepCursor = null;
    renderRecipe();
    bake();
  }

  function encodeHashState() {
    const payload = JSON.stringify({
      recipe: serializeRecipe(),
      input: els.inputText.value
    });
    const bytes = new TextEncoder().encode(payload);
    let bin = "";
    bytes.forEach((b) => (bin += String.fromCharCode(b)));
    return "#state=" + btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function tryLoadFromHash() {
    if (!location.hash.startsWith("#state=")) return false;
    try {
      let b64 = location.hash.slice("#state=".length).replace(/-/g, "+").replace(/_/g, "/");
      while (b64.length % 4 !== 0) b64 += "=";
      const bin = atob(b64);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      const parsed = JSON.parse(new TextDecoder().decode(bytes));
      if (typeof parsed.input === "string") els.inputText.value = parsed.input;
      if (Array.isArray(parsed.recipe)) loadRecipeFromArray(parsed.recipe);
      return true;
    } catch (_) {
      return false;
    }
  }

  /* ---------- Event Wiring ---------- */
  els.opsSearch.addEventListener("input", () => {
    state.searchQuery = els.opsSearch.value;
    renderOperations();
  });

  els.recipeDropzone.addEventListener("dragover", (e) => {
    e.preventDefault();
    els.recipeDropzone.classList.add("drag-over");
  });

  els.recipeDropzone.addEventListener("dragleave", (e) => {
    if (!els.recipeDropzone.contains(e.relatedTarget)) {
      els.recipeDropzone.classList.remove("drag-over");
    }
  });

  els.recipeDropzone.addEventListener("drop", (e) => {
    e.preventDefault();
    els.recipeDropzone.classList.remove("drag-over");
    if (!dragSource) return;
    if (dragSource.type === "op") {
      addOperationToRecipe(dragSource.opId);
    } else if (dragSource.type === "step") {
      const [moved] = state.recipe.splice(dragSource.index, 1);
      state.recipe.push(moved);
      state.stepCursor = null;
      renderRecipe();
      scheduleBake();
    }
  });

  els.inputText.addEventListener("input", () => {
    els.inputStats.textContent = formatStats(els.inputText.value);
    scheduleBake();
  });

  // File drag & drop into Input
  els.inputDropzone.addEventListener("dragover", (e) => {
    if (e.dataTransfer.types.includes("Files")) {
      e.preventDefault();
      els.inputDropzone.classList.add("drag-over");
    }
  });
  els.inputDropzone.addEventListener("dragleave", () => {
    els.inputDropzone.classList.remove("drag-over");
  });
  els.inputDropzone.addEventListener("drop", (e) => {
    if (!e.dataTransfer.files || !e.dataTransfer.files.length) return;
    e.preventDefault();
    els.inputDropzone.classList.remove("drag-over");
    readFileIntoInput(e.dataTransfer.files[0]);
  });

  els.fileInput.addEventListener("change", () => {
    if (els.fileInput.files && els.fileInput.files[0]) {
      readFileIntoInput(els.fileInput.files[0]);
      els.fileInput.value = "";
    }
  });

  function readFileIntoInput(file) {
    const reader = new FileReader();
    reader.onload = () => {
      els.inputText.value = String(reader.result || "");
      els.inputStats.textContent = formatStats(els.inputText.value);
      showToast(`Loaded ${file.name}`);
      scheduleBake();
    };
    reader.readAsText(file);
  }

  els.btnBake.addEventListener("click", () => {
    state.stepCursor = null;
    renderRecipe();
    bake();
  });

  els.btnStep.addEventListener("click", () => {
    if (!state.recipe.length) return;
    if (state.stepCursor === null || state.stepCursor >= state.recipe.length - 1) {
      state.stepCursor = 0;
    } else {
      state.stepCursor++;
    }
    renderRecipe();
    bake();
  });

  els.chkAutobake.addEventListener("change", () => {
    state.autoBake = els.chkAutobake.checked;
    if (state.autoBake) bake();
  });

  els.btnClearRecipe.addEventListener("click", () => {
    state.recipe = [];
    state.stepCursor = null;
    renderRecipe();
    scheduleBake();
  });

  els.btnClearInput.addEventListener("click", () => {
    els.inputText.value = "";
    els.inputStats.textContent = formatStats("");
    scheduleBake();
  });

  els.btnToInput.addEventListener("click", () => {
    els.inputText.value = els.outputText.value;
    state.recipe = [];
    state.stepCursor = null;
    renderRecipe();
    bake();
    showToast("Moved output to input");
  });

  els.btnCopyOutput.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(els.outputText.value);
      showToast("Output copied to clipboard");
    } catch (_) {
      els.outputText.select();
      document.execCommand("copy");
      showToast("Output copied");
    }
  });

  els.btnSaveOutput.addEventListener("click", () => {
    const blob = new Blob([els.outputText.value], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "cyberchef-output.txt";
    a.click();
    URL.revokeObjectURL(url);
  });

  els.btnSample.addEventListener("click", () => {
    els.inputText.value = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJjeWJlcmNoZWYtbGl0ZSIsIm5hbWUiOiJBbGljZSIsInJvbGUiOiJkZXZlbG9wZXIiLCJpYXQiOjE3MzUyOTAwMDB9.demo-signature";
    state.recipe = [createStep("jwt_decode")];
    state.stepCursor = null;
    renderRecipe();
    bake();
    showToast("Loaded JWT Decode sample");
  });

  els.btnShare.addEventListener("click", async () => {
    const hash = encodeHashState();
    history.replaceState(null, "", hash);
    try {
      await navigator.clipboard.writeText(location.href);
      showToast("Shareable URL copied to clipboard");
    } catch (_) {
      showToast("URL updated in address bar");
    }
  });

  let modalMode = "export";

  els.btnExportRecipe.addEventListener("click", () => {
    modalMode = "export";
    els.modalTitle.textContent = "Export Recipe (JSON)";
    els.modalJson.value = JSON.stringify(serializeRecipe(), null, 2);
    els.modalJson.readOnly = true;
    els.modalConfirm.textContent = "Copy JSON";
    els.modalError.classList.add("hidden");
    els.recipeModal.showModal();
  });

  els.btnImportRecipe.addEventListener("click", () => {
    modalMode = "import";
    els.modalTitle.textContent = "Import Recipe (JSON)";
    els.modalJson.value = "";
    els.modalJson.readOnly = false;
    els.modalJson.placeholder = '[{"opId": "from_base64", "args": {}}]';
    els.modalConfirm.textContent = "Import";
    els.modalError.classList.add("hidden");
    els.recipeModal.showModal();
  });

  els.modalConfirm.addEventListener("click", async (e) => {
    if (modalMode === "export") {
      e.preventDefault();
      try {
        await navigator.clipboard.writeText(els.modalJson.value);
        showToast("Recipe JSON copied");
      } catch (_) {}
      els.recipeModal.close();
      return;
    }
    e.preventDefault();
    try {
      const parsed = JSON.parse(els.modalJson.value);
      loadRecipeFromArray(parsed);
      els.recipeModal.close();
      showToast("Recipe imported");
    } catch (err) {
      els.modalError.textContent = err.message;
      els.modalError.classList.remove("hidden");
    }
  });

  // Theme toggle
  const savedTheme = localStorage.getItem("cyberchef_theme") || "dark";
  applyTheme(savedTheme);

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    els.btnTheme.textContent = theme === "dark" ? "☀️ Light" : "🌙 Dark";
    localStorage.setItem("cyberchef_theme", theme);
  }

  els.btnTheme.addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme");
    applyTheme(cur === "dark" ? "light" : "dark");
  });

  // Keyboard shortcut: Ctrl/Cmd + Enter to Bake
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      state.stepCursor = null;
      renderRecipe();
      bake();
    }
  });

  /* ---------- Init ---------- */
  renderOperations();
  if (!tryLoadFromHash()) {
    renderRecipe();
    bake();
  }
})();
