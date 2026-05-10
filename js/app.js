(function () {
  const chipsEl = document.getElementById("chips");
  const ingredientInput = document.getElementById("ingredient-input");
  const chipField = document.getElementById("chip-field");
  const findBtn = document.getElementById("find-btn");
  const clearBtn = document.getElementById("clear-btn");
  const grid = document.getElementById("results-grid");
  const emptyState = document.getElementById("empty-state");
  const resultsCount = document.getElementById("results-count");
  const template = document.getElementById("card-template");
  const emptyTitle = document.getElementById("empty-title");
  const emptyText = document.getElementById("empty-text");

  /** @type {typeof window.RECIPE_DB} */
  const recipes = window.RECIPE_DB || [];

  /** @type {string[]} raw display strings per chip */
  let chipValues = [];

  function showEmpty(kind) {
    emptyState.classList.remove("hidden");
    if (kind === "welcome") {
      emptyTitle.textContent = "جاهز للبحث";
      emptyText.textContent =
        "أضف المكونات ثم اضغط «اعرض الوصفات» لعرض كل الوصفات المناسبة لقائمتك.";
    } else if (kind === "need-ingredients") {
      emptyTitle.textContent = "أضف مكوناً واحداً على الأقل";
      emptyText.textContent = "اكتب في الحقل واضغط Enter أو فاصلة لإضافة كل مكون، ثم ولّد الوصفات.";
    } else if (kind === "no-match") {
      emptyTitle.textContent = "لا توجد وصفات قريبة من قائمتك";
      emptyText.textContent =
        "جرّب إضافة مكونات أكثر أو صياغة مختلفة. يمكن توسيع القائمة من ملف الوصفات المحلي.";
    }
  }

  function hideEmpty() {
    emptyState.classList.add("hidden");
  }

  function normalizeToken(s) {
    return s
      .trim()
      .replace(/\s+/g, " ")
      .replace(/[\u0640\u0610-\u061A]/g, "")
      .replace(/^ال+/u, "")
      .toLowerCase();
  }

  function userTokensFromChips() {
    return chipValues.map((v) => normalizeToken(v)).filter(Boolean);
  }

  function parseChunkToTokens(chunk) {
    return chunk
      .split(/[\n،,؛;]+/u)
      .map((p) => p.trim())
      .filter(Boolean);
  }

  function addChipsFromString(str) {
    const tokens = parseChunkToTokens(str);
    let added = 0;
    for (const t of tokens) {
      if (!chipValues.includes(t)) {
        chipValues.push(t);
        added++;
      }
    }
    if (added) renderChips();
  }

  /** يدمج ما كتبته في الحقل دون الاعتماد على blur (مهم على الجوال وبعض المتصفحات). */
  function flushPendingInput() {
    const v = ingredientInput.value.trim();
    if (!v) return;
    addChipsFromString(v);
    ingredientInput.value = "";
  }

  function renderChips() {
    chipsEl.innerHTML = "";
    chipValues.forEach((value, index) => {
      const chip = document.createElement("span");
      chip.className = "chip";
      chip.setAttribute("role", "listitem");

      const text = document.createElement("span");
      text.className = "chip__text";
      text.textContent = value;

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "chip__remove";
      removeBtn.setAttribute("aria-label", `إزالة ${value}`);
      removeBtn.textContent = "×";
      removeBtn.addEventListener("click", () => {
        chipValues.splice(index, 1);
        renderChips();
        ingredientInput.focus();
      });

      chip.appendChild(text);
      chip.appendChild(removeBtn);
      chipsEl.appendChild(chip);
    });
  }

  function ingredientMatches(userTokens, recipeIngredient) {
    const target = normalizeToken(recipeIngredient);
    if (!target) return false;
    return userTokens.some((u) => {
      if (!u) return false;
      return u === target || u.includes(target) || target.includes(u);
    });
  }

  function scoreRecipe(userTokens, recipeIngredients) {
    let matched = 0;
    const have = [];
    const miss = [];
    for (const ing of recipeIngredients) {
      if (ingredientMatches(userTokens, ing)) {
        matched++;
        have.push(ing);
      } else {
        miss.push(ing);
      }
    }
    const ratio = recipeIngredients.length ? matched / recipeIngredients.length : 0;
    return { matched, ratio, have, miss };
  }

  function formatPercent(p) {
    return `${Math.round(p * 100)}٪`;
  }

  function renderRecipes() {
    flushPendingInput();
    const userTokens = userTokensFromChips();

    grid.innerHTML = "";

    if (userTokens.length === 0) {
      showEmpty("need-ingredients");
      resultsCount.textContent = "لم تُضف مكونات بعد.";
      return;
    }

    const scored = recipes.map((r) => {
      const { matched, ratio, have, miss } = scoreRecipe(userTokens, r.ingredients);
      return { recipe: r, matched, ratio, have, miss };
    });

    const sortFn = (a, b) =>
      b.ratio - a.ratio || b.matched - a.matched || a.recipe.title.localeCompare(b.recipe.title, "ar");

    let filtered = scored.filter((x) => x.ratio >= 0.35).sort(sortFn);

    let partialFallback = false;
    if (filtered.length === 0) {
      filtered = scored.filter((x) => x.matched >= 1).sort(sortFn).slice(0, 12);
      partialFallback = filtered.length > 0;
    }

    if (filtered.length === 0) {
      showEmpty("no-match");
      resultsCount.textContent = "لا توجد مطابقة كافية — أضف مكونات أكثر.";
      return;
    }

    hideEmpty();
    const fallbackNote = partialFallback
      ? " — إظهار تطابق جزئي (أضف المكونات الناقصة أو جرّب قائمة أطول)."
      : "";
    resultsCount.textContent = `${filtered.length} وصفة مرتبة حسب التطابق.${fallbackNote}`;

    for (const { recipe, ratio, have, miss } of filtered) {
      const node = template.content.cloneNode(true);
      const card = node.querySelector(".card");
      const complete = miss.length === 0;

      card.classList.toggle("card--complete", complete);

      node.querySelector(".badge--time").textContent = recipe.time;
      node.querySelector(".badge--match").textContent = complete
        ? "كل المكونات متوفرة"
        : `تطابق ${formatPercent(ratio)}`;

      node.querySelector(".card__title").textContent = recipe.title;
      node.querySelector(".card__desc").textContent = recipe.description;

      const listHave = node.querySelector(".chip-list--have");
      have.forEach((ing) => {
        const li = document.createElement("li");
        li.textContent = ing;
        listHave.appendChild(li);
      });

      const missBlock = node.querySelector(".card__block--missing");
      const listMiss = node.querySelector(".chip-list--miss");
      if (miss.length > 0) {
        miss.forEach((ing) => {
          const li = document.createElement("li");
          li.textContent = ing;
          listMiss.appendChild(li);
        });
      } else {
        missBlock.classList.add("hidden");
      }

      const ol = node.querySelector(".steps__list");
      recipe.steps.forEach((step) => {
        const li = document.createElement("li");
        li.textContent = step;
        ol.appendChild(li);
      });

      grid.appendChild(node);
    }
  }

  ingredientInput.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      renderRecipes();
      return;
    }

    if (e.key === "Enter") {
      e.preventDefault();
      const v = ingredientInput.value;
      if (v.trim()) {
        addChipsFromString(v);
        ingredientInput.value = "";
      } else {
        renderRecipes();
      }
      return;
    }

    if (e.key === "," || e.key === "،") {
      e.preventDefault();
      const v = ingredientInput.value.replace(/[,،]\s*$/u, "").trim();
      if (v) addChipsFromString(v);
      ingredientInput.value = "";
      return;
    }

    if (e.key === "Backspace" && ingredientInput.value === "" && chipValues.length > 0) {
      chipValues.pop();
      renderChips();
    }
  });

  ingredientInput.addEventListener("blur", () => {
    const v = ingredientInput.value.trim();
    if (v) {
      addChipsFromString(v);
      ingredientInput.value = "";
    }
  });

  ingredientInput.addEventListener("paste", (e) => {
    const text = e.clipboardData?.getData("text") ?? "";
    if (text.includes(",") || text.includes("،") || text.includes("\n")) {
      e.preventDefault();
      addChipsFromString(text);
    }
  });

  chipField.addEventListener("click", (e) => {
    if (e.target.closest(".chip__remove")) return;
    ingredientInput.focus();
  });

  findBtn.addEventListener("click", () => renderRecipes());

  clearBtn.addEventListener("click", () => {
    chipValues = [];
    renderChips();
    ingredientInput.value = "";
    grid.innerHTML = "";
    showEmpty("welcome");
    resultsCount.textContent = "";
    ingredientInput.focus();
  });
})();
