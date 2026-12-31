// Browser QA against the local production export. See FINAL_QA_REPORT.md for setup.
const pw = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const axe = require("axe-core");
const output = process.env.BTL_ARTIFACTS || require("node:os").tmpdir();
const engine = process.argv[2] || "chromium";
const dir = path.join(output, engine);
fs.mkdirSync(dir, {recursive:true});
const baseURL = "http://127.0.0.1:8031";

async function run(browser) {
  const errors = [];
  console.log(engine, browser.version());
  const context = await browser.newContext({baseURL, viewport:{width:1440,height:960}, deviceScaleFactor:2, reducedMotion:"reduce"});
  context.setDefaultTimeout(10000);
  context.on("page", p => p.on("pageerror", error => errors.push(error.message)));
  const page = await context.newPage();
  const button = (name,p=page) => p.getByRole("button",{name}).first();
  const click = (name,p) => button(name,p).click();
  const has = (loc, re) => loc.evaluate((el, source)=>new RegExp(source).test(el.innerText), re.source);
  const wait = (s,p=page) => p.getByText(s).first().waitFor();
  const snapshot = async (name,p=page,scan=false) => {
    await p.evaluate(()=>document.fonts.ready);
    const overflow = await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    if (overflow) {
      console.log("overhang",await p.evaluate(()=>Array.from(document.querySelectorAll("*")).filter(el=>el.getBoundingClientRect().right>innerWidth).slice(0,6).map(el=>[el.tagName,el.className,el.getBoundingClientRect().right-innerWidth])));
      errors.push([name,"overflow",overflow]);
    }
    await p.screenshot({path:path.join(dir, name+".jpg"),fullPage:true,scale:"css",quality:82});
    if (scan) {
      await p.evaluate(axe.source);
      const issues = await p.evaluate(async()=> (await axe.run({runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21a","wcag21aa"]}})).violations.map(v=>[v.id,v.nodes[0].target,v.nodes[0].failureSummary]));
      if (issues.length) errors.push([name,issues]);
    }
    console.log(name, "overflow",overflow,JSON.stringify(errors.at(-1)??""));
  };
  const print = async (p,name) => {
    await p.emulateMedia({media:"print"});
    await p.evaluate(()=>document.fonts.ready);
    assert.equal(await p.locator(".top").isVisible(),false);
    await snapshot(name,p);
    if (engine==="chromium") {
      const pdf = await p.pdf({path:path.join(dir,name+".pdf"),preferCSSPageSize:true,printBackground:true});
      const pages=pdf.toString("binary").match(/\/Type \/Page\b/g)?.length;
      console.log(name,"pages",pages);
      if (pages!==1) errors.push([name,pages]);
    }
    await p.emulateMedia({media:"screen"});
  };
  await page.goto("/");
  await button(/Issue sample/).waitFor();
  assert(await page.locator(".judge-link").isVisible());
  // macOS WebKit defaults to Option-Tab for links.
  await page.keyboard.press(engine === "webkit" ? "Alt+Tab" : "Tab");
  if (engine === "webkit" && !await page.locator(".skip:focus-visible").count()) {
    console.log("WebKit needs explicit link focus");
    await page.locator(".skip").focus();
  }
  console.log("first focus",await page.evaluate(()=>[document.activeElement.innerText.slice(0,32),getComputedStyle(document.activeElement).outline]));
  assert.equal(await page.locator(".skip:focus-visible").count(),1);
  await page.keyboard.press("Enter");
  assert.equal(await page.locator("main:focus").count(),1);
  assert(await page.evaluate(()=>matchMedia("(prefers-reduced-motion: reduce)").matches && getComputedStyle(document.querySelector(".btn")).transitionDuration==="0s"));
  await snapshot("home");
  await click(/Issue sample/);
  await click("View inclusion proof");
  await wait(/Inclusion verified/);
  await page.getByText(/View hash path/).click();
  console.log(await page.locator(".inspection [role=status]").innerText());
  const paper=await context.newPage();
  await paper.goto(await page.getByText("Print copy",{exact:true}).first().getAttribute("href"));
  await paper.locator(".paper .qr svg").waitFor();
  const qr=path.join(dir,"qr.png");
  await paper.locator(".paper .qr").screenshot({path:qr});
  await print(paper,"land");
  await paper.getByText(/without a camera/).click();
  await wait(/newest version/,paper);
  await paper.locator(".facts").waitFor();
  assert(await has(paper.locator(".facts"),/1\.25/));
  await page.getByLabel("New area in hectares").fill("1.25001");
  assert(await button("Simulate office edit").isDisabled());
  await page.getByLabel("New area in hectares").fill("1.75");
  await click("Simulate office edit");
  await wait(/5,000 m²/);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByText("Download evidence").first().click()]);
  await download.saveAs(path.join(dir,"evidence.json"));
  const report=await context.newPage();
  await report.goto(await page.getByRole("link",{name:/Audit report/}).getAttribute("href"));
  await report.locator(".report").waitFor();
  assert(await has(report.locator(".report"),/5,000/));
  await print(report,"audit");
  await report.close();
  await click("Review correction");
  await click("Only restore");
  await wait(/original value is back/);
  assert(await has(page.locator(".record"),/1\.25/));
  await click(/Record a genuine/);
  await click("Record correction");
  await wait(/Correction recorded/);
  await page.getByText("View as registrar").click();
  await page.setViewportSize({width:768,height:1024});
  await page.getByLabel("Survey number").fill("४५/२");
  await click("Look up");
  await page.locator(".facts").waitFor();
  assert(await has(page.locator(".facts"),/1\.30/));
  await page.locator("input[name=copy]").last().check();
  await page.locator(".verdict.old").waitFor();
  await snapshot("registrar",page,true);
  await page.getByLabel("Survey number").fill("999999/999");
  await click("Look up");
  await wait(/No record found/);
  assert.equal(await page.locator(".facts").count(),0);
  await paper.reload();
  await wait(/This copy is out of date/,paper);
  await paper.setViewportSize({width:390,height:844});
  for(const lang of ["hi","mr","en"]) {
    await paper.locator("input[value="+lang+"]").check();
    await paper.waitForFunction(lang=>document.documentElement.lang===lang,lang);
    await snapshot(lang,paper,engine==="chromium");
  }
  await page.goto("/office/");
  await button(/Review and sign/).waitFor();
  await page.getByLabel("Area (hectares)").fill("0.8001");
  await click(/Review and sign/);
  await page.locator("dialog[open]").waitFor();
  await page.keyboard.press("Escape");
  await page.locator("dialog[open]").waitFor({state:"hidden"});
  await snapshot("office",page,engine==="chromium");
  for(const type of ["land","rti_application","rti_reply","certificate"]) {
    if (type!=="land") await page.locator("form select").first().selectOption(type);
    await click(/Review and sign/);
    await click("Sign and issue");
    await wait(/Logged as entry/);
    const copy=await context.newPage();
    await copy.goto(await page.getByText(/Print paper copy of entry/).first().getAttribute("href"));
    await copy.locator(".paper .qr svg").waitFor();
    if (type==="land") {
      await click(/Forge the paper/,copy);
      console.log("precision after forgery",await copy.locator(".paper table").innerText());
      if (!await has(copy.locator(".paper table"),/1\.3001/)) errors.push("forged decimal lost precision");
    } else await print(copy,type);
    await copy.close();
  }
  await page.setViewportSize({width:360,height:800});
  await page.goto("/auditor/");
  await page.locator("#keys").waitFor();
  await snapshot("auditor",page,engine==="chromium");
  await page.goto("/tests/");
  await click(/Run all 18/);
  await page.locator("table.cards").waitFor({timeout:30000});
  assert.equal(await page.locator("table.cards tbody tr").count(),18);
  await click(/Build a/);
  await page.locator(".figures").nth(1).waitFor();
  console.log("lab", (await page.locator(".figures").allInnerTexts()).join(" ").replace(/\s+/g," "));
  await snapshot("lab",page,engine==="chromium");
  await paper.goto("/verify/");
  await paper.locator(".scanbox").waitFor();
  const installation=await paper.evaluate(async()=>{
    const keys=JSON.parse(localStorage.getItem("btl-trust"));
    if (!navigator.serviceWorker || !window.caches) return null;
    const reg=await navigator.serviceWorker.getRegistration();
    const cachesFound=await caches.keys();
    const files=(await (await caches.open(cachesFound.find(k=>k.startsWith("btl-"))||"missing")).keys()).map(r=>new URL(r.url).pathname);
    return {controller:navigator.serviceWorker.controller?.state, worker:reg?.active?.scriptURL,count:files.length,app:files.includes("/verify/"),wasm:files.includes("/scan/zxing_reader.wasm"),scripts:files.filter(x=>x.endsWith(".js")).length,keys:keys?.witnesses?.length};
  });
  console.log("installation",installation);
  await wait("Offline ready",paper);
  assert(installation.app && installation.wasm && installation.scripts && installation.keys===3 && installation.controller==="activated");
  await context.setOffline(true);
  await paper.reload({waitUntil:"domcontentloaded"});
  await paper.locator(".scanbox").waitFor();
  await wait(/signed checkpoint offline/,paper);
  await paper.locator("input[type=file]").setInputFiles(qr);
  await paper.locator(".facts").waitFor();
  await wait(/Latest version unavailable/,paper);
  assert(await has(paper.locator(".facts"),/1\.25/));
  await snapshot("offline",paper);
  await context.setOffline(false);
  await click("Retry latest version",paper);
  await wait(/This copy is out of date/,paper);
  await wait(/Ask for version 2/,paper);
  console.log("offline upload and reconnect passed");
  assert.deepEqual(errors,[]);
}
(async()=>{
  const browser=await pw[engine].launch();
  try {await run(browser);} finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
