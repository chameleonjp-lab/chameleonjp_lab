// Shared by the interactive directory and its static HTML edition.
const LabCatalog = (() => {
  const HIDDEN_GAME_CARD_SLUGS = new Set([
    "songen_wo_kakeyouka3",
    "inu_to_amayadori"
  ]);

  // Supabaseへ接続できない場合も、非公開にしたゲームを固定一覧から表示しない。
  const FALLBACK_INACTIVE_GAME_SLUGS = new Set([
    "test",
    "popoyamanobori",
    "hakodase",
    "doppan",
    "kakomare",
    "hoketto",
    "nagashimasu",
    "robobon",
    "wanawana",
    "oitate",
    "masumen",
    "mamonokiri",
    "pachipachi",
    "hakoyoke",
    "kakenuke",
    "erabaretan"
  ]);

  // Curated games that show a play counter without a score ranking.
  const PLAY_ONLY_GAMES = [{
    slug: "head_spinner",
    title: "ヘッドスピナー",
    url: "https://chameleonjp.com/head_spinner/",
    description: "左右にスワイプしてヘッドスピンを開始。加速しながら傾きと反対側の円をタップして、20秒で何回転できるかに挑戦！ 100回転ごとに5秒延長。",
    releaseDate: "2026-12-19",
    displayOrder: 78,
    isActive: true,
    playOnly: true
  }, {
    slug: "rotation_reversi",
    title: "回転リバーシ",
    url: "https://chameleonjp-lab.github.io/rotation_reversi/",
    description: "コマが同心円のリングに沿って回転するリバーシ。6×6・8×8・10×10の盤面で、CPU・2人・オンライン対戦を楽しめます。",
    releaseDate: "2026-12-10",
    displayOrder: 76,
    isActive: true,
    playOnly: true
  }];

  function withPlayOnlyGames(games) {
    // Always use reviewed copy, even if an old snapshot contains duplicates.
    games = games.filter(game => game.slug !== "head_spinner" && game.slug !== "inu_to_amayadori");
    const exists = new Set(games.map(game => game.slug));
    const countOnly = new Set(PLAY_ONLY_GAMES.map(game => game.slug));
    return [...games.map(game => countOnly.has(game.slug) ? {...game, playOnly:true} : game),
      ...PLAY_ONLY_GAMES.filter(game => !exists.has(game.slug)).map(game => ({...game}))];
  }

  function isVisibleGame(game, live) {
    return game.isActive !== false && !HIDDEN_GAME_CARD_SLUGS.has(game.slug) &&
      (live || !FALLBACK_INACTIVE_GAME_SLUGS.has(game.slug));
  }

  function cleanText(value) {
    if (value === null || value === undefined) return undefined;
    const text = String(value).trim();
    if (!text || text.toLowerCase() === "null") return undefined;
    return text;
  }

  const VERIFIED_PLAY_URL_MOVES = new Map([
    ["https://chameleonjp-lab.github.io/porch_pirate/", "https://chameleonjp.com/porch_pirate/"],
    ["https://chameleonjp-lab.github.io/Medjedshin_ha_mamotteru/", "https://chameleonjp-lab.github.io/medjedshin_ha_mamotteru/"],
    ["https://chameleonjp.codeberg.page/yume_wo_mitandakedosa/", "https://chameleonjp-lab.github.io/yume_wo_mitandakedosa/"],
    ["https://chameleonjp.codeberg.page/jouzuni_kakerukana/", "https://chameleonjp-lab.github.io/jouzunikakerukana/"],
    ["https://chameleonjp.codeberg.page/sandoicchi/", "https://chameleonjp-lab.github.io/sandoicchi/"],
    ["https://chameleonjp.codeberg.page/toreba_iinoyo/", "https://chameleonjp-lab.github.io/torebaiinoyo/"],
    ["https://chameleonjp.codeberg.page/meoshi_wo_seisu/", "https://chameleonjp-lab.github.io/meoshi_wo_seisu/"],
    ["https://chameleonjp.codeberg.page/kodomo_demo_tokechau/", "https://chameleonjp-lab.github.io/kodomodemo_toketyau/"],
    ["https://chameleonjp.codeberg.page/maketara_omae_no_sei_dakara/", "https://chameleonjp-lab.github.io/maketara_omaenoseidakara/"],
    ["https://chameleonjp.codeberg.page/shiwakezaru/", "https://chameleonjp-lab.github.io/shiwakezaru/"],
    ["https://chameleonjp.codeberg.page/juden_ga/", "https://chameleonjp-lab.github.io/juuden_ga/"],
    ["https://chameleonjp.codeberg.page/nayuta_no_himatsubushi/", "https://chameleonjp-lab.github.io/himatubushi/"],
    ["https://chameleonjp.codeberg.page/maron_hikou/", "https://chameleonjp-lab.github.io/maron_hikou/"],
    ["https://chameleonjp.codeberg.page/kuma_no_fpsagashi/", "https://chameleonjp-lab.github.io/kuma_no_fpsagashi/"],
    ["https://chameleonjp.codeberg.page/songen_wo_kakeyouka2/", "https://chameleonjp-lab.github.io/songen_wo_kakeyouka2/"],
    ["https://chameleonjp.codeberg.page/johba/", "https://chameleonjp-lab.github.io/johba/"],
    ["https://chameleonjp.codeberg.page/binkarabin/", "https://chameleonjp-lab.github.io/binkarabin/"],
    ["https://chameleonjp.codeberg.page/toremeshi/", "https://chameleonjp-lab.github.io/toremeshi/"],
    ["https://chameleonjp.codeberg.page/kanijan/", "https://chameleonjp-lab.github.io/kanijan/"],
    ["https://chameleonjp.codeberg.page/koroshine/", "https://chameleonjp-lab.github.io/koroshine/"],
    ["https://chameleonjp.codeberg.page/uchikaeru/", "https://chameleonjp-lab.github.io/uchikaeru/"],
    ["https://chameleonjp.codeberg.page/hito_wo_yurusuna/", "https://chameleonjp-lab.github.io/hito_wo_yurusuna/"],
    ["https://chameleonjp.codeberg.page/songen_wo_kakeyouka/", "https://chameleonjp-lab.github.io/songen_wo_kakeyouka/"],
    ["https://chameleonjp.codeberg.page/bekutoru/", "https://chameleonjp-lab.github.io/bekutoru/"],
    ["https://chameleonjp.codeberg.page/anatano_1byou/", "https://chameleonjp-lab.github.io/anatano_1byou/"],
    ["https://chameleonjp.codeberg.page/suiteki_catch/", "https://chameleonjp-lab.github.io/suitekicatch/"],
    ["https://chameleonjp.codeberg.page/torani_yasashiku/", "https://chameleonjp-lab.github.io/toraniyasashiku/"],
    ["https://chameleonjp.codeberg.page/machigai_mikke/", "https://chameleonjp-lab.github.io/matigaimikke/"],
    ["https://chameleonjp.codeberg.page/emojihiroi/", "https://chameleonjp-lab.github.io/emojihiroi/"]
  ]);

  function withVerifiedPlayUrl(game) {
    if (game.slug === "head_spinner" || game.slug === "inu_to_amayadori" || game.slug === "kubitori_hyakushou" || game.slug === "usagi_no_hoshihiroi" || game.slug === "irregular" || game.slug === "santa_-flyingdisc" || game.slug === "korenanda" || game.slug === "100m_hashigo" || game.slug === "sruatnec" || game.slug === "bonnoumekkyaku_joyanokane") return game;
    const original = game.url;
    // Keep lookup keys stable if a new catalog outlives a rollback.
    const key = typeof original === "string"
      ? original.replace(/^https:\/\/chameleonjp\.com(\/[a-z0-9_-]+\/)$/i, "https://chameleonjp-lab.github.io$1")
      : original;
    const url = VERIFIED_PLAY_URL_MOVES.get(key) || (key !== original ? key : null);
    if (!url) return game;

    // Match complete URL tokens, not an alias, an unrelated link, or a query variant.
    const shareText = typeof game.shareText === "string"
      ? game.shareText.replace(/https:\/\/[^\s<>"'、。！？（）]+/g, link => link === original ? url : link)
      : game.shareText;
    return { ...game, url, shareText };
  }

  function shareTextFor(row, title, description, url) {
    return cleanText(row?.share_text) || `${title || ""}\n${description || ""}\n${url || ""}`.trim();
  }

  function rowToGame(row) {
    const slug = cleanText(row.game_slug);
    const title = slug === "liquid_reversi" ? "リキッドリバーシ" : cleanText(row.title) || slug || "タイトル確認中";
    const description = cleanText(row.description) || "説明は準備中です。";
    const url = slug === "porch_pirate" ? "https://chameleonjp.com/porch_pirate/" : cleanText(row.game_url) || "";
    const shareText = shareTextFor(row, title, description, url);
    return {
      displayOrder: Number(row.display_order || 0),
      slug,
      ...(slug === "porch_pirate" || slug === "kubitori_hyakushou" || slug === "usagi_no_hoshihiroi" || slug === "irregular" || slug === "santa_-flyingdisc" || slug === "korenanda" || slug === "100m_hashigo" || slug === "sruatnec" || slug === "bonnoumekkyaku_joyanokane" ? {playOnly:true} : {}),
      title,
      url,
      description,
      isActive: row.is_active !== false,
      releaseDate: cleanText(row.release_date),
      shareText: slug === "porch_pirate" ? [title, description, url].join("\n")
        : slug === "liquid_reversi" ? shareText.replaceAll("液体オセロ", title) : shareText
    };
  }

  function buildGamesFromRows(rows, sabasabaCard) {
    const bySlug = new Map(rows.map((row) => [cleanText(row.game_slug), row]));
    const games = [];
    const used = new Set();

    rows.forEach((row) => {
      const slug = cleanText(row.game_slug);
      if (!slug || used.has(slug)) return;

      if (sabasabaCard.statsSlugs.includes(slug)) {
        const statsSlugs = sabasabaCard.statsSlugs.filter((mode) => bySlug.has(mode));
        const base = rowToGame(bySlug.get(statsSlugs[0]));
        games.push({
          ...base,
          slug: sabasabaCard.slug,
          title: sabasabaCard.title,
          description: sabasabaCard.description,
          shareText: sabasabaCard.shareText,
          detailSlug: sabasabaCard.detailSlug,
          rankingSlug: base.slug,
          statsSlugs
        });
        statsSlugs.forEach((mode) => used.add(mode));
        return;
      }

      const elevatorModes = ["elevator_jump_normal_ej6_lift5", "elevator_jump_hard_ej6_lift5"];
      if (elevatorModes.includes(slug)) {
        const statsSlugs = elevatorModes.filter(mode => bySlug.has(mode));
        const base = rowToGame(bySlug.get(statsSlugs[0]));
        games.push({ ...base, slug: "elevator_jump", title: "エレベータージャンプ",
          detailSlug: "elevator_jump", rankingSlug: base.slug, statsSlugs });
        statsSlugs.forEach(mode => used.add(mode));
        return;
      }

      if (slug === "faitofuraito_normal" || slug === "faitofuraito_easy") {
        const normal = bySlug.get("faitofuraito_normal") || row;
        const base = rowToGame(normal);
        games.push({
          ...base,
          slug: "faitofuraito",
          title: "ファイトフライト",
          detailSlug: "faitofuraito",
          rankingSlug: "faitofuraito_normal",
          statsSlugs: ["faitofuraito_normal", "faitofuraito_easy"]
        });
        used.add("faitofuraito_normal");
        used.add("faitofuraito_easy");
        return;
      }

      if (slug === "meoshi_wo_seisu_normal" || slug === "meoshi_wo_seisu_hard") {
        const normal = bySlug.get("meoshi_wo_seisu_normal");
        const hard = bySlug.get("meoshi_wo_seisu_hard") || row;
        const base = rowToGame(hard);
        games.push({
          ...base,
          slug: "meoshi_wo_seisu",
          title: "目押しを制す",
          description: cleanText(normal?.description) || base.description,
          detailSlug: "meoshi_wo_seisu",
          rankingSlug: "meoshi_wo_seisu_hard",
          statsSlugs: ["meoshi_wo_seisu_normal", "meoshi_wo_seisu_hard"]
        });
        used.add("meoshi_wo_seisu_normal");
        used.add("meoshi_wo_seisu_hard");
        return;
      }

      if (slug === "machigai_mikke_easy" || slug === "machigai_mikke_hard" || slug === "machigai_mikke_super_hard") {
        const easy = bySlug.get("machigai_mikke_easy");
        const superHard = bySlug.get("machigai_mikke_super_hard") || row;
        const base = rowToGame(superHard);
        games.push({
          ...base,
          slug: "machigai_mikke",
          title: "間違いみっけ",
          description: cleanText(easy?.description) || base.description,
          detailSlug: "machigai_mikke",
          rankingSlug: "machigai_mikke_super_hard",
          statsSlugs: ["machigai_mikke_easy", "machigai_mikke_hard", "machigai_mikke_super_hard"]
        });
        used.add("machigai_mikke_easy");
        used.add("machigai_mikke_hard");
        used.add("machigai_mikke_super_hard");
        return;
      }

      games.push(rowToGame(row));
      used.add(slug);
    });

    return games;
  }

  const areas = {
    action: { label: "アクション", symbol: "ϟ", games: "sruatnec 100m_hashigo santa_flyingdisc irregular usagi_no_hoshihiroi kubitori_hyakushou head_spinner bekutoru faitofuraito galaxy_shark goriragouu haken_no_santaclaus himatubushi hito_wo_yurusuna ikagetto inubo johba junglegym_onigokko kakomare kanijan koroshine maron_hikou medjedshin_ha_mamotteru mojisu_mahou songen_wo_kakeyouka songen_wo_kakeyouka2 songen_wo_kakeyouka3 takkeu tsunawataru uchikaeru yume_wo_mitandakedosa".split(" ") },
    puzzle: { label: "パズル", symbol: "◇", games: "korenanda binkarabin chameleol emojihiroi iroate ironarabe jouzunikakerukana kodomodemo_toketyau kuma_no_fpsagashi liquid_reversi rotation_reversi masumen matigaimikke sabasaba sainome sandoicchi shiwakezaru tomatooku toremeshi".split(" ") },
    timing: { label: "タイミング", symbol: "◎", games: "bonnoumekkyaku_joyanokane anatano_1byou elevator_jump hanabin juuden_ga maketara_omaenoseidakara meoshi_wo_seisu paripari porch_pirate saisupi suitekicatch toraniyasashiku torebaiinoyo".split(" ") }
  };
  const areaByGame = new Map(Object.entries(areas).flatMap(([area, entry]) =>
    entry.games.map(key => [key, area])));
  function detailUrlFor(game) {
    const slug = cleanText(game.detailSlug) || cleanText(game.slug);
    if (slug === "inubo") return "/chameleonjp_lab/inubo-ranking.html";
    return `/chameleonjp_lab/ranking.html?game=${encodeURIComponent(slug)}`;
  }

  return { detailUrlFor, areas, areaByGame, buildGamesFromRows, cleanText, isVisibleGame, withVerifiedPlayUrl, withPlayOnlyGames };
})();
if (typeof module !== "undefined" && module.exports) module.exports = LabCatalog;
