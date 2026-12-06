import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { chromium, type BrowserContext, type Page } from "playwright";
import {
  CHARACTER_CONSISTENCY_PREFIX,
  PATHS,
  STYLE_ANCHOR,
} from "../config/styleConfig.js";
import type { Scene, Storyboard } from "../types/pipeline.js";

const DEFAULT_FLOW_URL = "https://labs.google/fx/tools/flow";
const PROFILE_DIR = path.join(PATHS.root, ".mega-flow-profile");

let loginContext: BrowserContext | null = null;

export function getGoogleFlowUrl(): string {
  return (process.env.GOOGLE_FLOW_URL || DEFAULT_FLOW_URL).trim();
}

function resolveBrowserExecutable(): string | undefined {
  const custom = process.env.FLOW_BROWSER_EXECUTABLE?.trim();
  if (custom && fs.existsSync(custom)) return custom;

  const candidates = [
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
  ];
  return candidates.find((p) => fs.existsSync(p));
}

async function launchFlowContext(): Promise<BrowserContext> {
  await fsp.mkdir(PROFILE_DIR, { recursive: true });
  const executablePath = resolveBrowserExecutable();

  return chromium.launchPersistentContext(PROFILE_DIR, {
    headless: false,
    ...(executablePath ? { executablePath } : {}),
    viewport: { width: 1280, height: 860 },
    args: ["--disable-blink-features=AutomationControlled"],
  });
}

export async function openFlowLoginSession(): Promise<{ url: string; alreadyOpen: boolean }> {
  const url = getGoogleFlowUrl();
  if (loginContext) {
    try {
      const pages = loginContext.pages();
      if (pages.length > 0) {
        await pages[0].bringToFront();
        return { url, alreadyOpen: true };
      }
    } catch {
      loginContext = null;
    }
  }

  const context = await launchFlowContext();
  loginContext = context;
  context.on("close", () => {
    if (loginContext === context) {
      loginContext = null;
    }
  });

  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
  return { url, alreadyOpen: false };
}

function buildFullFlowPrompt(
  task: { use_character: boolean; image_prompt: string },
  flowVisual?: { styleAnchor?: string; characterPrefix?: string },
): string {
  const parts: string[] = [];
  if (task.use_character) {
    parts.push((flowVisual?.characterPrefix ?? CHARACTER_CONSISTENCY_PREFIX).trim());
  }
  parts.push(task.image_prompt.trim());
  parts.push((flowVisual?.styleAnchor ?? STYLE_ANCHOR).trim());
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

async function findPromptInput(page: Page) {
  const selectors = [
    'textarea[placeholder*="Describe" i]',
    'textarea[placeholder*="prompt" i]',
    'textarea[placeholder*="Create" i]',
    'textarea[placeholder*="Write" i]',
    'textarea[placeholder*="Escribe" i]',
    'textarea:not([placeholder*="Search" i]):not([placeholder*="Buscar" i])',
    '[role="textbox"][contenteditable="true"]',
    '[contenteditable="true"]',
  ];

  for (const sel of selectors) {
    const loc = page.locator(sel).first();
    if ((await loc.count()) > 0 && (await loc.isVisible().catch(() => false))) {
      return loc;
    }
  }
  return null;
}

async function ensureInFlowProject(page: Page): Promise<void> {
  const baseUrl = getGoogleFlowUrl();
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.waitForTimeout(2500);

  if (page.url().includes("accounts.google.com")) {
    throw new Error(
      "Google Flow pidió iniciar sesión. Usa primero el botón 'Abrir Flow (Login)' en la pestaña Escenas.",
    );
  }

  if (page.url().includes("/project/")) {
    return;
  }

  const newProjectSelectors = [
    'button:has-text("New project")',
    'button:has-text("Nuevo proyecto")',
    'a:has-text("New project")',
    'a:has-text("Nuevo proyecto")',
    'button:has-text("Create new")',
    'button:has-text("Crear nuevo")',
    '[data-testid*="new-project" i]',
  ];

  for (const sel of newProjectSelectors) {
    const btn = page.locator(sel).first();
    if ((await btn.count()) > 0 && (await btn.isVisible().catch(() => false))) {
      await btn.click();
      try {
        await page.waitForURL(/\/project\//, { timeout: 15000 });
        await page.waitForTimeout(2000);
        return;
      } catch {
        await page.waitForTimeout(2500);
        if (page.url().includes("/project/")) return;
      }
    }
  }

  const directInput = await findPromptInput(page);
  if (directInput) return;

  const visibleButtons = await listVisibleButtonLabels(page);
  throw new Error(
    `No se pudo entrar a un proyecto en Google Flow (URL: ${page.url()}). Botones: ${visibleButtons.join(" | ")}`,
  );
}

async function listVisibleButtonLabels(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll("button, [role='button'], [role='combobox']"))
      .filter((el) => {
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      })
      .map((el) => {
        const text = (el.textContent || "").trim().replace(/\s+/g, " ");
        const aria = el.getAttribute("aria-label") || "";
        return aria && aria !== text ? `${text} [${aria}]`.trim() : text;
      })
      .filter((t) => t.length > 0 && t.length < 60)
      .slice(0, 20),
  );
}

async function clearAttachedIngredients(page: Page): Promise<void> {
  // Solo eliminar chips de ingredientes que contengan una imagen/miniatura (nunca chips de texto como "Agente")
  for (let pass = 0; pass < 4; pass++) {
    const removed = await page.evaluate(() => {
      const textbox = document.querySelector('[role="textbox"][contenteditable="true"], textarea');
      let promptBox: Element | null = textbox;
      while (promptBox && promptBox.parentElement && promptBox.parentElement !== document.body) {
        if (
          promptBox.querySelector(
            'button[aria-label*="Iniciar generación" i], button[aria-label*="Start generation" i]',
          )
        ) {
          break;
        }
        promptBox = promptBox.parentElement;
      }
      const root = promptBox || document.body;

      const chipImgs = Array.from(root.querySelectorAll("img")).filter((img) => {
        const rect = img.getBoundingClientRect();
        return rect.width >= 16 && rect.width <= 220 && rect.height >= 16;
      });
      for (const img of chipImgs) {
        const chip = img.closest("div, span, li");
        const buttons = Array.from(chip?.querySelectorAll("button") ?? []);
        const closeBtn = buttons.find((b) => {
          const label = `${b.getAttribute("aria-label") || ""} ${b.textContent || ""}`.toLowerCase();
          return /close|cancel|clear|remove|delete|quitar|eliminar|cerrar|×|✕/.test(label);
        });
        if (closeBtn) {
          closeBtn.click();
          return true;
        }
      }
      return false;
    });
    if (!removed) break;
    await page.waitForTimeout(250);
  }
}

async function hasAttachedIngredientInPrompt(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const textbox =
      document.querySelector('[role="textbox"][contenteditable="true"]') ||
      document.querySelector("textarea");
    if (!textbox) return false;
    let promptBox: Element | null = textbox;
    while (promptBox && promptBox.parentElement && promptBox.parentElement !== document.body) {
      if (
        promptBox.querySelector(
          'button[aria-label*="Iniciar generación" i], button[aria-label*="Start generation" i]',
        )
      ) {
        break;
      }
      promptBox = promptBox.parentElement;
    }
    if (!promptBox) return false;

    const searchRoot = promptBox.parentElement && promptBox.parentElement !== document.body
      ? promptBox.parentElement
      : promptBox;

    // 1. Miniatura <img> o <canvas> dentro del compositor (excluyendo la galería de imágenes grandes)
    const hasImgOrCanvas = Array.from(searchRoot.querySelectorAll("img, canvas")).some((el) => {
      if (el.closest("article, [role='listitem'], [class*='gallery' i], [class*='feed' i]")) {
        return false;
      }
      const rect = el.getBoundingClientRect();
      return rect.width >= 12 && rect.width <= 240 && rect.height >= 12 && rect.height <= 240;
    });
    if (hasImgOrCanvas) return true;

    // 2. Miniatura con background-image CSS (inline o por clase)
    const hasBgImg = Array.from(searchRoot.querySelectorAll("div, span")).some((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.width < 12 || rect.width > 240 || rect.height < 12 || rect.height > 240) return false;
      const bg = getComputedStyle(el).backgroundImage || "";
      return bg.includes("url(");
    });
    if (hasBgImg) return true;

    // 3. Chip con texto character_ref o botón de quitar distinto de "Agente"
    const hasRefText = /character_ref/i.test(searchRoot.textContent || "");
    if (hasRefText) return true;

    const hasNonAgentRemoveBtn = Array.from(
      searchRoot.querySelectorAll(
        'button[aria-label*="Quitar" i], button[aria-label*="Eliminar" i], button[aria-label*="Remove" i], button[aria-label*="Delete" i]',
      ),
    ).some((btn) => {
      const chipText = (btn.closest("div, span, li")?.textContent || "").toLowerCase();
      return !chipText.includes("agente") && !chipText.includes("agent");
    });

    return hasNonAgentRemoveBtn;
  });
}

async function closeIngredientModalIfOpen(page: Page): Promise<void> {
  const modalMarker = page
    .locator(
      'button:has-text("Añadir a petición"), button:has-text("Add to prompt"), button:has-text("Subir archivo"), .cdk-overlay-backdrop-showing',
    )
    .first();

  if ((await modalMarker.count()) === 0 || !(await modalMarker.isVisible().catch(() => false))) {
    return;
  }

  await page.keyboard.press("Escape").catch(() => {});
  await page.waitForTimeout(250);

  const backdrop = page.locator(".cdk-overlay-backdrop-showing").first();
  if ((await backdrop.count()) > 0 && (await backdrop.isVisible().catch(() => false))) {
    await backdrop.click({ position: { x: 20, y: 20 }, force: true }).catch(() => {});
    await page.waitForTimeout(250);
  }
}

async function clickAddToPromptIfVisible(page: Page): Promise<boolean> {
  const addToPromptSelectors = [
    'button:has-text("Añadir a petición")',
    'button:has-text("Add to prompt")',
    'button:has-text("Agregar a petición")',
    'button[aria-label*="Añadir a petición" i]',
    'button[aria-label*="Add to prompt" i]',
  ];

  for (const sel of addToPromptSelectors) {
    const btn = page.locator(sel).first();
    if ((await btn.count()) > 0 && (await btn.isVisible().catch(() => false))) {
      await btn.click({ force: true }).catch(() => {});
      await page.waitForTimeout(450);
      return true;
    }
  }
  return false;
}

async function uploadViaOpenIngredientModal(
  page: Page,
  characterRefPath: string,
): Promise<boolean> {
  const uploadButtons = [
    'button:has-text("Subir archivo")',
    'button[aria-label*="Subir archivo" i]',
    'button:has-text("Upload file")',
    'button:has-text("Subir")',
    'button:has-text("Upload")',
    '[role="menuitem"]:has-text("Subir")',
    '[role="menuitem"]:has-text("Upload")',
  ];

  for (const sel of uploadButtons) {
    const uploadBtn = page.locator(sel).first();
    if ((await uploadBtn.count()) === 0 || !(await uploadBtn.isVisible().catch(() => false))) {
      continue;
    }
    const chooserPromise = page.waitForEvent("filechooser", { timeout: 2500 }).catch(() => null);
    await uploadBtn.click({ force: true }).catch(() => {});
    const chooser = await chooserPromise;
    if (chooser) {
      await chooser.setFiles(characterRefPath);
      await page.waitForTimeout(1500);
      return true;
    }
  }

  const afterInput = page.locator('input[type="file"]').first();
  if ((await afterInput.count()) > 0) {
    await afterInput.setInputFiles(characterRefPath);
    await page.waitForTimeout(1500);
    return true;
  }

  return false;
}

async function uploadCharacterReferenceOnce(
  page: Page,
  characterRefPath: string,
): Promise<boolean> {
  if (!fs.existsSync(characterRefPath)) return false;

  await closeIngredientModalIfOpen(page);

  const addButtons = [
    'button[aria-label*="Añadir ingredientes" i]',
    'button[aria-label*="Add ingredients" i]',
    'button[aria-label*="ingredient" i]',
    'button:has-text("Ingredients")',
    'button:has-text("Ingredientes")',
    'button[aria-label*="Reference" i]',
  ];

  for (const sel of addButtons) {
    const btn = page.locator(sel).first();
    if ((await btn.count()) === 0 || !(await btn.isVisible().catch(() => false))) continue;

    const fileChooserPromise = page.waitForEvent("filechooser", { timeout: 1200 }).catch(() => null);
    await btn.click({ force: true }).catch(() => {});
    const chooser = await fileChooserPromise;
    if (chooser) {
      await chooser.setFiles(characterRefPath);
      await page.waitForTimeout(1500);
      await closeIngredientModalIfOpen(page);
      return true;
    }

    await page.waitForTimeout(500);
    const uploaded = await uploadViaOpenIngredientModal(page, characterRefPath);
    if (uploaded) {
      await closeIngredientModalIfOpen(page);
      return true;
    }
    await closeIngredientModalIfOpen(page);
  }

  const directInput = page.locator('input[type="file"]').first();
  if ((await directInput.count()) > 0) {
    await directInput.setInputFiles(characterRefPath);
    await page.waitForTimeout(1500);
    await closeIngredientModalIfOpen(page);
    return true;
  }

  return false;
}

async function attachExistingProjectIngredient(
  page: Page,
  characterRefPath: string,
): Promise<boolean> {
  if (await hasAttachedIngredientInPrompt(page)) {
    return true;
  }

  await closeIngredientModalIfOpen(page);

  const addButtons = [
    'button[aria-label*="Añadir ingredientes" i]',
    'button[aria-label*="Add ingredients" i]',
  ];

  for (const sel of addButtons) {
    if (await hasAttachedIngredientInPrompt(page)) {
      return true;
    }

    const btn = page.locator(sel).first();
    if ((await btn.count()) === 0 || !(await btn.isVisible().catch(() => false))) continue;

    await btn.click({ force: true }).catch(() => {});
    await page.waitForTimeout(700);

    // Cambiar a la pestaña "Subidas" / "Uploads" DENTRO del popup modal (nunca en la barra lateral principal)
    const modalUploadsTab = page
      .locator(
        '.cdk-overlay-container button:has-text("Subidas"), .cdk-overlay-container [role="tab"]:has-text("Subidas"), .cdk-overlay-container :text-is("Subidas"), [role="dialog"] button:has-text("Subidas"), [role="dialog"] :text-is("Subidas"), .cdk-overlay-container button:has-text("Uploads"), .cdk-overlay-container :text-is("Uploads"), [role="dialog"] :text-is("Uploads")',
      )
      .first();
    const uploadsTabClicked =
      (await modalUploadsTab.count()) > 0 && (await modalUploadsTab.isVisible().catch(() => false));
    if (uploadsTabClicked) {
      await modalUploadsTab.click({ force: true }).catch(() => {});
      await page.waitForTimeout(450);
    }

    // Seleccionar character_ref dentro del popup modal (o el primer elemento con imagen si no muestra el nombre)
    const refEntry = page
      .locator('.cdk-overlay-container :text("character_ref"), [role="dialog"] :text("character_ref")')
      .first();
    let entryClicked = false;
    if ((await refEntry.count()) > 0 && (await refEntry.isVisible().catch(() => false))) {
      await refEntry.click({ force: true }).catch(() => {});
      entryClicked = true;
      await page.waitForTimeout(350);
    } else {
      const firstModalImg = page.locator('.cdk-overlay-container img, [role="dialog"] img').first();
      if ((await firstModalImg.count()) > 0 && (await firstModalImg.isVisible().catch(() => false))) {
        await firstModalImg.click({ force: true }).catch(() => {});
        entryClicked = true;
        await page.waitForTimeout(350);
      }
    }

    // En Flow, hacer clic en el elemento de Subidas puede adjuntarlo y cerrar el modal automáticamente
    if (await hasAttachedIngredientInPrompt(page)) {
      await closeIngredientModalIfOpen(page);
      return true;
    }

    const added = await clickAddToPromptIfVisible(page);
    if (added) {
      await page.waitForTimeout(600);
    }
    await closeIngredientModalIfOpen(page);
    if (await hasAttachedIngredientInPrompt(page)) {
      return true;
    }

    const diag = await page.evaluate(() => {
      const tb =
        document.querySelector('[role="textbox"][contenteditable="true"]') ||
        document.querySelector("textarea");
      let box: Element | null = tb;
      while (box && box.parentElement && box.parentElement !== document.body) {
        if (box.querySelector('button[aria-label*="Iniciar generación" i]')) break;
        box = box.parentElement;
      }
      const root = box?.parentElement && box.parentElement !== document.body ? box.parentElement : box;
      const imgs = root
        ? Array.from(root.querySelectorAll("img")).map((i) => {
            const r = i.getBoundingClientRect();
            return `${Math.round(r.width)}x${Math.round(r.height)}`;
          })
        : [];
      return {
        rootClass: root?.className || "",
        imgs,
        overlayOpen: Boolean(document.querySelector(".cdk-overlay-backdrop-showing")),
      };
    });
    console.log(
      `[Flow][Diag] uploadsTab=${uploadsTabClicked} entry=${entryClicked} added=${added} overlay=${diag.overlayOpen} imgs=[${diag.imgs.join(",")}]`,
    );

    // Si aún no había archivo en el modal, subirlo aquí mismo y luego pulsar "Añadir a petición"
    if (!entryClicked && (await uploadViaOpenIngredientModal(page, characterRefPath))) {
      await clickAddToPromptIfVisible(page);
      await page.waitForTimeout(600);
      await closeIngredientModalIfOpen(page);
      if (await hasAttachedIngredientInPrompt(page)) {
        return true;
      }
    }

    await closeIngredientModalIfOpen(page);
  }

  return await hasAttachedIngredientInPrompt(page);
}

async function clickVerticalOptionIfVisible(page: Page): Promise<boolean> {
  const ratioTargets = [
    'button:has-text("9:16")',
    '[role="option"]:has-text("9:16")',
    '[role="menuitem"]:has-text("9:16")',
    '[role="menuitemradio"]:has-text("9:16")',
    '[role="tab"]:has-text("9:16")',
    'button:has-text("Vertical")',
    '[role="option"]:has-text("Vertical")',
    '[role="tab"]:has-text("Vertical")',
    'button:has-text("Portrait")',
    '[role="option"]:has-text("Portrait")',
    '[role="tab"]:has-text("Portrait")',
    'button:has-text("crop_9_16")',
    'button:has-text("crop_portrait")',
    'button[aria-label*="9:16" i]',
    'button[aria-label*="Vertical" i]',
    'button[aria-label*="Portrait" i]',
  ];

  for (const sel of ratioTargets) {
    const el = page.locator(sel).first();
    if ((await el.count()) > 0 && (await el.isVisible().catch(() => false))) {
      await el.click().catch(() => {});
      await page.waitForTimeout(300);
      return true;
    }
  }
  return false;
}

async function clickSingleOutputIfVisible(page: Page): Promise<boolean> {
  const x1Targets = [
    'button:has-text("x1")',
    '[role="tab"]:has-text("x1")',
    '[role="option"]:has-text("x1")',
    '[role="menuitemradio"]:has-text("x1")',
    'button[aria-label*="x1" i]',
  ];

  for (const sel of x1Targets) {
    const el = page.locator(sel).first();
    if ((await el.count()) > 0 && (await el.isVisible().catch(() => false))) {
      await el.click().catch(() => {});
      await page.waitForTimeout(200);
      return true;
    }
  }
  return false;
}

async function closeSettingsPopover(page: Page, trigger: ReturnType<Page["locator"]>): Promise<void> {
  await page.keyboard.press("Escape").catch(() => {});
  await page.waitForTimeout(200);

  const backdrop = page.locator(".cdk-overlay-backdrop-showing").first();
  if ((await backdrop.count()) > 0 && (await backdrop.isVisible().catch(() => false))) {
    await backdrop.click({ position: { x: 20, y: 20 }, force: true }).catch(() => {});
    await page.waitForTimeout(250);
  }

  const popoverMarker = page.locator('.credit-cost-label, button:has-text("4:3"), button:has-text("x4")').first();
  if ((await popoverMarker.count()) > 0 && (await popoverMarker.isVisible().catch(() => false))) {
    await trigger.click({ force: true }).catch(() => {});
    await page.waitForTimeout(250);
  }

  if ((await popoverMarker.count()) > 0 && (await popoverMarker.isVisible().catch(() => false))) {
    await page.mouse.click(24, 200).catch(() => {});
    await page.waitForTimeout(250);
  }
}

async function selectVerticalAspectRatio(page: Page): Promise<boolean> {
  if (await clickVerticalOptionIfVisible(page)) return true;

  const menuTriggers = [
    'button[aria-label="Activador de ajustes"]',
    'button[aria-label*="Activador de ajustes" i]',
    'button:has-text("crop_16_9")',
    'button[aria-label*="Settings trigger" i]',
    'button:has-text("16:9")',
    'button:has-text("Landscape")',
    'button[aria-label*="aspect" i]',
    'button[aria-label*="ratio" i]',
  ];

  for (const triggerSel of menuTriggers) {
    const trigger = page.locator(triggerSel).first();
    if ((await trigger.count()) === 0 || !(await trigger.isVisible().catch(() => false))) continue;
    await trigger.click().catch(() => {});
    await page.waitForTimeout(500);

    const verticalOk = await clickVerticalOptionIfVisible(page);
    await clickSingleOutputIfVisible(page);
    await closeSettingsPopover(page, trigger);

    if (verticalOk) {
      return true;
    }
  }

  return false;
}

async function clickGenerateButton(page: Page): Promise<boolean> {
  const generateSelectors = [
    'button[aria-label*="Iniciar generación" i]',
    'button[aria-label*="Start generation" i]',
    'button[aria-label*="Generate" i]',
    'button[aria-label*="Create" i]',
    'button[aria-label*="Send" i]',
    'button:has-text("Generate")',
    'button:has-text("Create")',
    'button[type="submit"]',
  ];

  for (const sel of generateSelectors) {
    const btn = page.locator(sel).last();
    if (
      (await btn.count()) > 0 &&
      (await btn.isVisible().catch(() => false)) &&
      (await btn.isEnabled().catch(() => false))
    ) {
      await btn.click({ force: true });
      return true;
    }
  }
  return false;
}

interface CandidateImage {
  src: string;
  isVertical: boolean;
  cardText: string;
  taggedSceneId: number | null;
}

const FEED_CARD_SELECTOR =
  "article, [role='listitem'], [class*='card' i], [class*='tile' i], [class*='item' i], [class*='generation' i], [data-testid*='generation' i]";

async function markExistingFeedCards(page: Page): Promise<void> {
  await page.evaluate((sel) => {
    const cards = Array.from(document.querySelectorAll(sel));
    for (const card of cards) {
      if (card.closest('[role="textbox"], [class*="prompt" i], [class*="composer" i], .cdk-overlay-container')) {
        continue;
      }
      const rect = card.getBoundingClientRect();
      if (rect.width < 120 || rect.height < 120) continue;
      if (rect.height > window.innerHeight * 0.9 || rect.width > window.innerWidth * 0.85) continue;
      if (!card.hasAttribute("data-mega-scene-id")) {
        card.setAttribute("data-mega-seen", "1");
      }
    }
  }, FEED_CARD_SELECTOR);
}

async function tagNewlyCreatedFeedCard(
  page: Page,
  sceneId: number,
  promptSnippet: string,
): Promise<boolean> {
  const deadline = Date.now() + 1800;
  while (Date.now() < deadline) {
    const tagged = await page.evaluate(
      ({ sel, id, snippet }) => {
        const cards = Array.from(document.querySelectorAll(sel));
        const candidates: Array<{ el: Element; area: number; hasPrompt: boolean }> = [];

        for (const card of cards) {
          if (
            card.closest('[role="textbox"], [class*="prompt" i], [class*="composer" i], .cdk-overlay-container')
          ) {
            continue;
          }
          if (card.hasAttribute("data-mega-seen") || card.hasAttribute("data-mega-scene-id")) {
            continue;
          }
          // Nunca etiquetar un contenedor que envuelve tarjetas previas o múltiples imágenes
          if (card.querySelector("[data-mega-seen], [data-mega-scene-id]")) {
            continue;
          }
          if (card.querySelectorAll("img").length > 2) {
            continue;
          }

          const cls = `${card.className || ""} ${card.id || ""}`.toLowerCase();
          if (
            !card.matches("article, [role='listitem']") &&
            /\b(list|grid|feed|gallery|container|wrapper|history|scroll)\b/.test(cls)
          ) {
            continue;
          }

          const rect = card.getBoundingClientRect();
          if (rect.width < 120 || rect.height < 120) continue;
          if (rect.height > window.innerHeight * 0.88 || rect.width > window.innerWidth * 0.82) {
            continue;
          }

          const normText = (card.textContent || "")
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^\p{L}\p{N}\s]/gu, " ")
            .replace(/\s+/g, " ")
            .trim();
          const hasPrompt = snippet.length >= 12 && normText.includes(snippet);
          candidates.push({ el: card, area: rect.width * rect.height, hasPrompt });
        }

        if (candidates.length === 0) return false;
        candidates.sort((a, b) => {
          if (a.hasPrompt !== b.hasPrompt) return a.hasPrompt ? -1 : 1;
          return a.area - b.area;
        });

        candidates[0].el.setAttribute("data-mega-scene-id", String(id));
        return true;
      },
      { sel: FEED_CARD_SELECTOR, id: sceneId, snippet: promptSnippet },
    );
    if (tagged) return true;
    await page.waitForTimeout(180);
  }
  return false;
}

async function collectLargeImageSrcs(page: Page): Promise<CandidateImage[]> {
  return page.evaluate(() => {
    const textbox =
      document.querySelector('[role="textbox"][contenteditable="true"]') ||
      document.querySelector("textarea");
    let composerRoot: Element | null = textbox;
    while (composerRoot && composerRoot.parentElement && composerRoot.parentElement !== document.body) {
      if (
        composerRoot.querySelector(
          'button[aria-label*="Iniciar generación" i], button[aria-label*="Start generation" i]',
        )
      ) {
        break;
      }
      composerRoot = composerRoot.parentElement;
    }

    const imgs = Array.from(document.querySelectorAll("img"));
    return imgs
      .filter((img) => {
        if (composerRoot && composerRoot.contains(img)) {
          return false;
        }
        if (img.closest('[role="textbox"], [class*="ingredient" i], .cdk-overlay-container')) {
          return false;
        }
        if (!img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0 || !img.src) {
          return false;
        }
        const rect = img.getBoundingClientRect();
        if (rect.width < 60 || rect.height < 60) {
          return false;
        }
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        return Math.max(w, h) >= 320 && Math.min(w, h) >= 160;
      })
      .map((img) => {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        const taggedEl = img.closest("[data-mega-scene-id]");
        const taggedRaw = Number(taggedEl?.getAttribute("data-mega-scene-id") || 0);
        const taggedSceneId = Number.isInteger(taggedRaw) && taggedRaw > 0 ? taggedRaw : null;

        const textParts: string[] = [
          img.getAttribute("alt") || "",
          img.getAttribute("title") || "",
          img.getAttribute("aria-label") || "",
        ];
        let node: Element | null = img.parentElement;
        for (let depth = 0; depth < 6 && node && node !== document.body; depth++) {
          const largeImgsInside = Array.from(node.querySelectorAll("img")).filter((i) => {
            const iw = i.naturalWidth || i.width || 0;
            const ih = i.naturalHeight || i.height || 0;
            return iw >= 160 && ih >= 160;
          }).length;
          const rect = node.getBoundingClientRect();
          if (largeImgsInside > 1 || rect.height > window.innerHeight * 0.85) {
            break;
          }
          textParts.push(
            node.getAttribute("aria-label") || "",
            node.getAttribute("title") || "",
            node.textContent || "",
          );
          node = node.parentElement;
        }

        const cardText = textParts
          .join(" ")
          .trim()
          .replace(/\s+/g, " ")
          .slice(0, 1500);
        return { src: img.src, isVertical: h > w, cardText, taggedSceneId };
      });
  });
}

function sha256(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

async function fetchImageViaPage(page: Page, src: string): Promise<Buffer> {
  const base64 = await page.evaluate(async (targetUrl) => {
    const res = await fetch(targetUrl, { credentials: "include" });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("No se pudo leer el blob de imagen"));
      reader.readAsDataURL(blob);
    });
  }, src);
  const dataPart = base64.split(",")[1] || "";
  if (!dataPart) {
    throw new Error("Respuesta vacía al descargar imagen en página.");
  }
  return Buffer.from(dataPart, "base64");
}

async function downloadCandidateBuffer(
  page: Page,
  src: string,
  capturedImageBuffers?: Map<string, Buffer>,
): Promise<Buffer> {
  const cached = capturedImageBuffers?.get(src);
  if (cached) {
    return cached;
  }

  if (src.startsWith("data:image/")) {
    const base64 = src.split(",")[1] || "";
    return Buffer.from(base64, "base64");
  }

  if (src.startsWith("blob:")) {
    return fetchImageViaPage(page, src);
  }

  try {
    const response = await page.context().request.get(src, {
      headers: { Referer: page.url() },
    });
    if (response.ok()) {
      return response.body();
    }
  } catch {
    // Fallback to in-page fetch with browser credentials
  }

  return fetchImageViaPage(page, src);
}

function normalizeForMatch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const MATCH_STOP_WORDS = new Set([
  "with", "that", "from", "into", "this", "your", "have", "will", "they", "them",
  "their", "what", "when", "where", "which", "about", "around", "scene", "image",
  "style", "pixar", "character", "person", "background", "lighting", "camera",
  "shot", "close", "medium", "wide", "frame", "vertical", "looking", "standing",
  "para", "como", "esta", "este", "con", "una", "unos", "unas", "sobre", "entre",
]);

interface FlowTask {
  sceneId: number;
  tagId: number;
  kind: "main" | "frame" | "insert";
  filename: string;
  image_prompt: string;
  use_character: boolean;
}

interface InFlightScene {
  task: FlowTask;
  startedAt: number;
  attempts: number;
  keywords: string[];
  snippet: string;
  midSnippet: string;
}

function scoreNormalizedTextAgainstInFlight(
  normText: string,
  inFlight: InFlightScene[],
): { bestItem: InFlightScene; bestScore: number; secondBestScore: number } | null {
  if (!normText || inFlight.length === 0) return null;

  let bestItem: InFlightScene | null = null;
  let bestScore = 0;
  let secondBestScore = 0;

  for (const item of inFlight) {
    let score = 0;
    if (item.snippet.length >= 14 && normText.includes(item.snippet)) {
      score += 12;
    }
    if (item.midSnippet.length >= 14 && normText.includes(item.midSnippet)) {
      score += 10;
    }

    const otherKeywords = new Set<string>();
    for (const other of inFlight) {
      if (other !== item) {
        for (const k of other.keywords) otherKeywords.add(k);
      }
    }

    for (const kw of item.keywords) {
      if (normText.includes(kw)) {
        score += otherKeywords.has(kw) ? 1 : 3;
      }
    }

    if (score > bestScore) {
      secondBestScore = bestScore;
      bestScore = score;
      bestItem = item;
    } else if (score > secondBestScore) {
      secondBestScore = score;
    }
  }

  if (!bestItem) return null;
  return { bestItem, bestScore, secondBestScore };
}

function matchCandidateToInFlight(
  candidate: CandidateImage,
  inFlight: InFlightScene[],
  requireVertical: boolean,
  apiSceneId: number | null,
  candidateFirstSeenAt: number,
): { item: InFlightScene; via: string; score: number } | null {
  if (inFlight.length === 0) return null;
  if (requireVertical && !candidate.isVertical) {
    const oldestAge = Date.now() - inFlight[0].startedAt;
    if (oldestAge < 10_000) return null;
  }

  // 0. Coincidencia exacta por respuesta de red de Google Flow
  if (apiSceneId !== null) {
    const apiMatch = inFlight.find((item) => item.task.tagId === apiSceneId);
    if (apiMatch) return { item: apiMatch, via: "api", score: 200 };
  }

  // 1. Coincidencia exacta por tarjeta etiquetada en el DOM al pulsar Generar
  if (candidate.taggedSceneId !== null) {
    const taggedMatch = inFlight.find((item) => item.task.tagId === candidate.taggedSceneId);
    if (taggedMatch) return { item: taggedMatch, via: "tagged", score: 100 };
  }

  // 2. Coincidencia por texto del prompt en el árbol DOM de la tarjeta
  const normCard = normalizeForMatch(candidate.cardText);
  const textMatch = scoreNormalizedTextAgainstInFlight(normCard, inFlight);
  if (
    textMatch &&
    (textMatch.bestScore >= 4 ||
      (textMatch.bestScore >= 3 && textMatch.bestScore - textMatch.secondBestScore >= 2))
  ) {
    return { item: textMatch.bestItem, via: "text", score: textMatch.bestScore };
  }

  // 3. Si solo hay 1 en vuelo, es esa; si hay varias sin etiqueta, fallback FIFO rápido
  if (inFlight.length === 1) {
    return { item: inFlight[0], via: "single", score: 1 };
  }
  const now = Date.now();
  if (now - candidateFirstSeenAt >= 8_000 || now - inFlight[0].startedAt >= 35_000) {
    return { item: inFlight[0], via: "fifo", score: 0 };
  }
  return null;
}

export interface FlowBatchOptions {
  storyboardPath: string;
  characterRefPath: string;
  scenesDir: string;
  concurrency?: number;
  sceneIds?: number[];
  flowVisual?: { styleAnchor?: string; characterPrefix?: string };
  onProgress?: (progress: { completed: number; total: number; lastSceneId: number }) => void;
}

export interface FlowBatchResult {
  total: number;
  generated: number;
  skipped: number;
  failed: Array<{ sceneId: number; error: string }>;
}

export async function generateFlowBatchScenes(
  options: FlowBatchOptions,
): Promise<FlowBatchResult> {
  if (!fs.existsSync(options.storyboardPath)) {
    throw new Error("No existe storyboard.json. Pega y guarda primero el bloque 4 en 1.");
  }

  const raw = await fsp.readFile(options.storyboardPath, "utf-8");
  const storyboard = JSON.parse(raw) as Storyboard;
  if (!Array.isArray(storyboard.scenes) || storyboard.scenes.length === 0) {
    throw new Error("El storyboard no contiene escenas.");
  }

  await fsp.mkdir(options.scenesDir, { recursive: true });

  const requestedIds = options.sceneIds?.length ? new Set(options.sceneIds) : null;
  const allTasks: FlowTask[] = [];
  for (const s of storyboard.scenes) {
    if (requestedIds && !requestedIds.has(s.id)) continue;
    const padded = String(s.id).padStart(3, "0");
    allTasks.push({
      sceneId: s.id,
      tagId: s.id,
      kind: "main",
      filename: `scene_${padded}.png`,
      image_prompt: s.image_prompt,
      use_character: s.use_character,
    });
    if (Array.isArray(s.extra_frames)) {
      s.extra_frames.forEach((f, idx) => {
        if (f?.image_prompt?.trim()) {
          allTasks.push({
            sceneId: s.id,
            tagId: s.id * 1000 + 10 + idx,
            kind: "frame",
            filename: `scene_${padded}_f${idx + 2}.png`,
            image_prompt: f.image_prompt.trim(),
            use_character: Boolean(f.use_character),
          });
        }
      });
    }
    if (s.insert?.image_prompt?.trim()) {
      allTasks.push({
        sceneId: s.id,
        tagId: s.id * 1000 + 1,
        kind: "insert",
        filename: `scene_${padded}_insert.png`,
        image_prompt: s.insert.image_prompt.trim(),
        use_character: false,
      });
    }
  }

  const targetTasks = allTasks.filter((t) => {
    if (requestedIds) return true;
    return !fs.existsSync(path.join(options.scenesDir, t.filename));
  });

  if (targetTasks.length === 0) {
    console.log("[Flow] Todas las escenas e inserts ya están generados.");
    return {
      total: allTasks.length,
      generated: 0,
      skipped: allTasks.length,
      failed: [],
    };
  }

  if (loginContext) {
    await loginContext.close().catch(() => {});
    loginContext = null;
  }

  const maxInFlight = Math.max(
    1,
    Math.min(10, Number(options.concurrency || process.env.FLOW_CONCURRENCY || 5)),
  );
  console.log(
    `[Flow] Modo 1 pestaña / 1 proyecto: generando ${targetTasks.length} imagen(es) (máx. ${maxInFlight} en vuelo)...`,
  );

  const context = await launchFlowContext();
  const page = context.pages()[0] ?? (await context.newPage());

  let generated = 0;
  let processed = 0;
  const failed: Array<{ sceneId: number; error: string }> = [];
  const totalTargets = targetTasks.length;
  options.onProgress?.({ completed: 0, total: totalTargets, lastSceneId: 0 });

  try {
    await ensureInFlowProject(page);
    const verticalSelected = await selectVerticalAspectRatio(page);
    console.log(
      `[Flow] Proyecto listo (9:16 + x1: ${verticalSelected ? "OK" : "manual/fallback"}).`,
    );

    const hasAnyCharacter = targetTasks.some((t) => t.use_character);
    let characterRefHash: string | null = null;
    if (hasAnyCharacter && fs.existsSync(options.characterRefPath)) {
      characterRefHash = sha256(await fsp.readFile(options.characterRefPath));
      const uploaded = await uploadCharacterReferenceOnce(page, options.characterRefPath);
      if (uploaded) {
        console.log("[Flow] character_ref.png subido una sola vez al proyecto.");
        const uploadDeadline = Date.now() + 10_000;
        while (Date.now() < uploadDeadline) {
          const imgs = await collectLargeImageSrcs(page);
          if (imgs.length > 0) break;
          await page.waitForTimeout(700);
        }
        if (!targetTasks[0]?.use_character) {
          await clearAttachedIngredients(page);
        }
      }
    }

    const knownSrcs = new Set<string>(
      (await collectLargeImageSrcs(page)).map((c) => c.src),
    );

    const pending: Array<{ task: FlowTask; attempts: number }> = targetTasks.map((task) => ({
      task,
      attempts: 0,
    }));
    const inFlight: InFlightScene[] = [];
    const capturedImageBuffers = new Map<string, Buffer>();
    const apiUrlToSceneId = new Map<string, number>();

    const lookupApiSceneId = (src: string): number | null => {
      const direct = apiUrlToSceneId.get(src);
      if (direct !== undefined) return direct;
      const baseSrc = src.split("?")[0];
      for (const [url, sceneId] of apiUrlToSceneId.entries()) {
        if (url.split("?")[0] === baseSrc) {
          return sceneId;
        }
      }
      return null;
    };

    page.on("response", async (response) => {
      try {
        const status = response.status();
        if (status < 200 || status >= 300) return;

        const ct = (response.headers()["content-type"] || "").toLowerCase();
        const url = response.url();

        if (ct.startsWith("image/")) {
          const buf = await response.body();
          if (buf.length >= 15_000) {
            if (capturedImageBuffers.size >= 120) {
              const oldestKey = capturedImageBuffers.keys().next().value;
              if (oldestKey !== undefined) {
                capturedImageBuffers.delete(oldestKey);
              }
            }
            capturedImageBuffers.set(url, buf);
          }
          return;
        }

        if (
          ct.includes("application/json") &&
          (url.includes("googleapis.com") || url.includes("labs.google"))
        ) {
          const text = await response.text();
          if (text.length > 5_000_000) return;

          const rawMatches =
            text.match(
              /https?:(?:\\\/\\\/|\/\/)[^\s"'\\]+(?:googleusercontent\.com|storage\.googleapis\.com)[^\s"'\\]*/g,
            ) || [];
          if (rawMatches.length === 0 || inFlight.length === 0) return;

          const postData = response.request().postData() || "";
          const normPayload = normalizeForMatch(`${postData} ${text}`);
          const scored = scoreNormalizedTextAgainstInFlight(normPayload, inFlight);
          if (scored && scored.bestScore >= 4) {
            for (const rawUrl of rawMatches) {
              const cleanUrl = rawUrl.replace(/\\\//g, "/").replace(/\\u0026/gi, "&");
              apiUrlToSceneId.set(cleanUrl, scored.bestItem.task.tagId);
            }
          }
        }
      } catch {
        // Ignore transient or closed-page response read errors
      }
    });

    const downloadedBuffers = new Map<string, Buffer>();
    const candidateFirstSeenAt = new Map<string, number>();
    const downloadFailures = new Map<string, number>();
    let lastDiagLogAt = Date.now();

    while (pending.length > 0 || inFlight.length > 0) {
      // 1. Enviar prompts 1 por 1 mientras inFlight < maxInFlight
      while (pending.length > 0 && inFlight.length < maxInFlight) {
        const next = pending.shift()!;
        const task = next.task;
        const taskLabel =
          task.kind === "insert"
            ? `Escena ${task.sceneId} (insert)`
            : task.kind === "frame"
              ? `Escena ${task.sceneId} (plano extra)`
              : `Escena ${task.sceneId}`;

        try {
          const fullPrompt = buildFullFlowPrompt(task, options.flowVisual);
          const needsCharacter = Boolean(
            task.use_character && fs.existsSync(options.characterRefPath),
          );
          const promptNeedle = normalizeForMatch(task.image_prompt).slice(0, 20);

          let readyToSend = false;
          for (let prepAttempt = 1; prepAttempt <= 5; prepAttempt++) {
            await closeIngredientModalIfOpen(page);

            const input = await findPromptInput(page);
            if (!input) {
              await page.waitForTimeout(400);
              continue;
            }

            const readCurrent = async () =>
              normalizeForMatch(
                (await input.inputValue().catch(() => "")) ||
                  (await input.innerText().catch(() => "")) ||
                  (await input.textContent().catch(() => "")) ||
                  "",
              );

            const currentVal = await readCurrent();
            const hasEnoughText =
              currentVal.length >= 15 && (!promptNeedle || currentVal.includes(promptNeedle));
            // Si ya hay texto largo en el editor y el chip ya está puesto, no volver a hacer fill() para no borrar el chip
            const chipAlreadyThere = await hasAttachedIngredientInPrompt(page);
            if (!hasEnoughText && !(chipAlreadyThere && currentVal.length >= 15)) {
              await input.click({ force: true });
              await input.fill(fullPrompt);
              await page.waitForTimeout(300);
            }

            if (needsCharacter) {
              if (!(await hasAttachedIngredientInPrompt(page))) {
                await attachExistingProjectIngredient(page, options.characterRefPath);
                await page.waitForTimeout(450);
              }
            } else if (await hasAttachedIngredientInPrompt(page)) {
              await clearAttachedIngredients(page);
              await page.waitForTimeout(250);
            }

            const hasChip = await hasAttachedIngredientInPrompt(page);
            const verifiedVal = await readCurrent();
            const hasPrompt =
              verifiedVal.length >= 15 && (!promptNeedle || verifiedVal.includes(promptNeedle));

            if (hasChip === needsCharacter && hasPrompt) {
              readyToSend = true;
              break;
            }

            console.log(
              `[Flow] ${taskLabel}: reintentando preparar compositor (intento ${prepAttempt}/5, chip=${hasChip}/${needsCharacter}, prompt=${hasPrompt}, len=${verifiedVal.length})...`,
            );
            await page.waitForTimeout(450);
          }

          if (!readyToSend) {
            throw new Error(
              needsCharacter
                ? `No se pudo confirmar el chip del personaje adjunto para ${taskLabel}.`
                : `No se pudo preparar el prompt limpio para ${taskLabel}.`,
            );
          }

          await markExistingFeedCards(page);
          const clicked = await clickGenerateButton(page);
          if (!clicked) {
            throw new Error("No se encontró el botón de generar en Google Flow.");
          }
          const normPrompt = normalizeForMatch(task.image_prompt);
          const snippet = normPrompt.slice(0, 28);
          const midStart = Math.max(0, Math.floor(normPrompt.length / 2) - 12);
          const midSnippet = normPrompt.slice(midStart, midStart + 24);
          const tagged = await tagNewlyCreatedFeedCard(page, task.tagId, snippet);

          const keywords = Array.from(
            new Set(
              normPrompt
                .split(" ")
                .filter((w) => w.length >= 4 && !MATCH_STOP_WORDS.has(w)),
            ),
          ).slice(0, 12);

          inFlight.push({
            task,
            startedAt: Date.now(),
            attempts: next.attempts + 1,
            keywords,
            snippet,
            midSnippet,
          });
          console.log(
            `[Flow] Prompt enviado: ${taskLabel} (en vuelo: ${inFlight.length}/${maxInFlight}, tag=${tagged ? "ok" : "none"})`,
          );

          await page.waitForTimeout(950);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          console.error(`[Flow] Error enviando ${taskLabel}: ${msg}`);
          processed += 1;
          failed.push({ sceneId: task.sceneId, error: msg });
          options.onProgress?.({
            completed: processed,
            total: totalTargets,
            lastSceneId: task.sceneId,
          });
        }
      }

      if (inFlight.length === 0) break;

      // 2. Revisar imágenes completadas en la galería
      await page.waitForTimeout(1500);
      const candidates = await collectLargeImageSrcs(page);
      let savedThisCycle = 0;
      let unseenCount = 0;

      for (const candidate of candidates) {
        if (knownSrcs.has(candidate.src)) continue;
        unseenCount += 1;
        if (inFlight.length === 0) break;

        try {
          let buffer = downloadedBuffers.get(candidate.src);
          if (!buffer) {
            buffer = await downloadCandidateBuffer(page, candidate.src, capturedImageBuffers);
            downloadedBuffers.set(candidate.src, buffer);
          }

          if (characterRefHash && sha256(buffer) === characterRefHash) {
            knownSrcs.add(candidate.src);
            downloadedBuffers.delete(candidate.src);
            continue;
          }

          let firstSeenAt = candidateFirstSeenAt.get(candidate.src);
          if (firstSeenAt === undefined) {
            firstSeenAt = Date.now();
            candidateFirstSeenAt.set(candidate.src, firstSeenAt);
          }

          const apiSceneId = lookupApiSceneId(candidate.src);
          const matchResult = matchCandidateToInFlight(
            candidate,
            inFlight,
            verticalSelected,
            apiSceneId,
            firstSeenAt,
          );
          if (!matchResult) continue;
          const { item: matched, via, score } = matchResult;

          knownSrcs.add(candidate.src);
          downloadedBuffers.delete(candidate.src);
          candidateFirstSeenAt.delete(candidate.src);
          downloadFailures.delete(candidate.src);

          const filename = matched.task.filename;
          const destPath = path.join(options.scenesDir, filename);
          await fsp.writeFile(destPath, buffer);

          const idx = inFlight.indexOf(matched);
          if (idx !== -1) inFlight.splice(idx, 1);

          generated += 1;
          processed += 1;
          savedThisCycle += 1;
          const savedLabel =
            matched.task.kind === "insert"
              ? `Insert escena ${matched.task.sceneId}`
              : matched.task.kind === "frame"
                ? `Plano extra escena ${matched.task.sceneId}`
                : `Escena ${matched.task.sceneId}`;
          console.log(
            `[Flow] ${savedLabel} guardada -> ${filename} (match=${via}:${score}, en vuelo: ${inFlight.length}/${maxInFlight})`,
          );
          options.onProgress?.({
            completed: processed,
            total: totalTargets,
            lastSceneId: matched.task.sceneId,
          });
        } catch (err) {
          const failures = (downloadFailures.get(candidate.src) ?? 0) + 1;
          downloadFailures.set(candidate.src, failures);
          const errMsg = err instanceof Error ? err.message : String(err);
          console.warn(
            `[Flow] Error descargando imagen candidata (intento ${failures}/3): ${errMsg}`,
          );
          if (failures >= 3) {
            knownSrcs.add(candidate.src);
            downloadedBuffers.delete(candidate.src);
            candidateFirstSeenAt.delete(candidate.src);
          }
        }
      }

      if (savedThisCycle === 0 && inFlight.length > 0 && Date.now() - lastDiagLogAt >= 10_000) {
        lastDiagLogAt = Date.now();
        console.log(
          `[Flow] Esperando ${inFlight.length} escena(s) en vuelo... (imgs DOM: ${candidates.length}, nuevas: ${unseenCount}, cache red: ${capturedImageBuffers.size})`,
        );
      }

      // 3. Control de timeouts para escenas atascadas (>150s)
      const now = Date.now();
      for (let i = inFlight.length - 1; i >= 0; i--) {
        const item = inFlight[i];
        if (now - item.startedAt > 150_000) {
          inFlight.splice(i, 1);
          if (item.attempts < 2) {
            console.warn(
              `[Flow] Tiempo agotado en escena ${item.task.sceneId} (${item.task.kind}); reintentando en cola...`,
            );
            pending.push({ task: item.task, attempts: item.attempts });
          } else {
            processed += 1;
            const msg = "Tiempo de espera agotado en Google Flow (150s).";
            console.error(`[Flow] Escena ${item.task.sceneId} (${item.task.kind}) fallida: ${msg}`);
            failed.push({ sceneId: item.task.sceneId, error: msg });
            options.onProgress?.({
              completed: processed,
              total: totalTargets,
              lastSceneId: item.task.sceneId,
            });
          }
        }
      }
    }
  } finally {
    await context.close().catch(() => {});
  }

  if (failed.length > 0 && generated === 0) {
    throw new Error(failed[0].error);
  }

  return {
    total: allTasks.length,
    generated,
    skipped: allTasks.length - targetTasks.length,
    failed,
  };
}
