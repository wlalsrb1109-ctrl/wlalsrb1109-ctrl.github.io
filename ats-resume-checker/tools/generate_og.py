#!/usr/bin/env python3
"""Render the Open Graph image at 1200x630.

    python3 ats-resume-checker/tools/generate_og.py

The card is drawn from HTML so the type is the same type the page uses; the
screenshot goes to assets/img/og-resume-lens.png.
"""
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _harness  # noqa: E402

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(HERE, "assets", "img", "og-resume-lens.png")

CARD = """<!DOCTYPE html>
<html><head><meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; }
  body {
    width: 1200px; height: 630px; background: #f7f6f2; color: #111827;
    font-family: "Liberation Sans", Arial, "Helvetica Neue", Helvetica, sans-serif;
    padding: 64px 72px; display: grid; grid-template-columns: 1.25fr 0.75fr; gap: 48px; align-items: center;
    border-top: 10px solid #111827;
  }
  .brand { display: flex; align-items: center; gap: 12px; font-size: 20px; font-weight: 650; letter-spacing: -0.01em; }
  .mark {
    width: 42px; height: 42px; border-radius: 10px; background: #111827; color: #f7f6f2;
    display: grid; place-items: center; font-size: 15px; font-weight: 700; letter-spacing: .02em;
  }
  h1 { font-size: 54px; line-height: 1.08; letter-spacing: -0.032em; font-weight: 680; margin-top: 30px; }
  h1 em { font-style: normal; box-shadow: inset 0 -16px 0 #e6f4ec; }
  p { font-size: 21px; line-height: 1.45; color: #4b5563; margin-top: 22px; max-width: 30ch; }
  .tags { display: flex; gap: 10px; margin-top: 30px; font-size: 14px; color: #6b7280; }
  .tags span { border: 1px solid #d3cec0; border-radius: 999px; padding: 6px 13px; background: #fff; }
  .card { background: #111827; border-radius: 18px; padding: 30px 30px 26px; color: #f3f1ea; }
  .score { display: flex; align-items: baseline; gap: 8px; }
  .score b { font-size: 82px; font-weight: 650; letter-spacing: -0.04em; line-height: 1; }
  .score i { font-style: normal; font-size: 19px; color: #a9a498; }
  .band { display: inline-block; margin-top: 12px; font-size: 13px; letter-spacing: .12em; text-transform: uppercase;
          font-weight: 700; color: #bbf7d0; background: #14532d; border: 1px solid #166534; border-radius: 999px; padding: 6px 12px; }
  .bars { margin-top: 26px; display: grid; gap: 14px; }
  .bar span { display: block; font-size: 13px; color: #d8d4c9; margin-bottom: 6px; }
  .track { height: 8px; border-radius: 999px; background: #2b3441; overflow: hidden; }
  .fill { height: 100%; background: #6ee7b7; border-radius: 999px; }
  .foot { margin-top: 26px; font-size: 13px; color: #8d887c; border-top: 1px solid #2b3441; padding-top: 14px; }
</style></head>
<body>
  <div>
    <div class="brand"><span class="mark">RL</span> Resume Lens</div>
    <h1>See your resume the way the <em>screening software</em> does.</h1>
    <p>Which of the ad's requirements your resume never mentions — and what a parser misreads.</p>
    <div class="tags"><span>Free</span><span>No upload</span><span>Printable report</span></div>
  </div>
  <div class="card">
    <div class="score"><b>74</b><i>/ 100</i></div>
    <div class="band">Good match</div>
    <div class="bars">
      <div class="bar"><span>Keyword coverage</span><div class="track"><div class="fill" style="width:78%"></div></div></div>
      <div class="bar"><span>Job title</span><div class="track"><div class="fill" style="width:100%"></div></div></div>
      <div class="bar"><span>Parsing</span><div class="track"><div class="fill" style="width:68%"></div></div></div>
      <div class="bar"><span>Reading</span><div class="track"><div class="fill" style="width:62%"></div></div></div>
    </div>
    <div class="foot">wlalsrb1109-ctrl.github.io/ats-resume-checker</div>
  </div>
</body></html>"""


def main():
    tmp = os.path.join(HERE, "tools", "_out", "_og.html")
    os.makedirs(os.path.dirname(tmp), exist_ok=True)
    with open(tmp, "w", encoding="utf-8") as fh:
        fh.write(CARD)

    with sync_playwright() as p:
        browser = _harness.launch(p)
        page = browser.new_page(viewport={"width": 1200, "height": 630}, device_scale_factor=1)
        page.goto("file://" + tmp, wait_until="load")
        page.wait_for_timeout(200)
        page.screenshot(path=OUT, clip={"x": 0, "y": 0, "width": 1200, "height": 630})
        browser.close()
    print("wrote %s (%d bytes)" % (OUT, os.path.getsize(OUT)))


if __name__ == "__main__":
    main()
