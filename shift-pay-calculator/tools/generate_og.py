#!/usr/bin/env python3
"""Render the Open Graph image at 1200x630.

    python3 shift-pay-calculator/tools/generate_og.py

The card is drawn from HTML so the type is the same type the page uses; the
screenshot goes to assets/img/og-shift-pay.png.
"""
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _harness  # noqa: E402

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(HERE, "assets", "img", "og-shift-pay.png")

CARD = """<!DOCTYPE html>
<html><head><meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; }
  body {
    width: 1200px; height: 630px; background: #f7f6f2; color: #111827;
    font-family: "Liberation Sans", Arial, "Helvetica Neue", Helvetica, sans-serif;
    padding: 60px 72px 54px; display: grid; grid-template-columns: 1.18fr 0.82fr; gap: 46px; align-items: center;
    border-top: 10px solid #111827;
  }
  .brand { display: flex; align-items: center; gap: 12px; font-size: 20px; font-weight: 650; letter-spacing: -0.01em; }
  .mark {
    width: 42px; height: 42px; border-radius: 10px; background: #111827; color: #f7f6f2;
    display: grid; place-items: center; font-size: 15px; font-weight: 700; letter-spacing: .02em;
  }
  h1 { font-size: 52px; line-height: 1.07; letter-spacing: -0.032em; font-weight: 680; margin-top: 28px; }
  h1 em { font-style: normal; color: #047857; }
  p { font-size: 20px; line-height: 1.45; color: #4b5563; margin-top: 20px; max-width: 30ch; }
  .tags { display: flex; gap: 10px; margin-top: 28px; font-size: 14px; color: #6b7280; }
  .tags span { border: 1px solid #d3cec0; border-radius: 999px; padding: 6px 13px; background: #fff; }
  .card { background: #111827; border-radius: 18px; padding: 28px 30px 24px; color: #f3f1ea; }
  .lab { font-size: 12px; letter-spacing: .14em; text-transform: uppercase; color: #a9a498; font-weight: 700; }
  .net { font-size: 58px; font-weight: 680; letter-spacing: -0.04em; line-height: 1.05; margin-top: 8px; }
  .sub { font-size: 14px; color: #d1ccc0; margin-top: 6px; }
  .split { display: flex; height: 12px; border-radius: 6px; overflow: hidden; margin-top: 26px; background: #2b3441; }
  .split i { display: block; height: 100%; }
  .rows { margin-top: 18px; font-size: 14px; color: #d8d4c9; }
  .row { display: flex; align-items: center; gap: 8px; padding: 5px 0; border-bottom: 1px solid #2b3441; }
  .row:last-child { border-bottom: 0; }
  .dot { width: 9px; height: 9px; border-radius: 2px; }
  .row b { margin-left: auto; font-weight: 600; color: #f3f1ea; }
  .foot { margin-top: 18px; font-size: 12px; color: #8d887c; }
</style></head>
<body>
  <div>
    <div class="brand"><span class="mark">SP</span> Shift Pay</div>
    <h1>What a week of shifts <em>really</em> pays.</h1>
    <p>Regular, overtime, night and holiday hours — split line by line, gross and net.</p>
    <div class="tags"><span>Free</span><span>No upload</span><span>Printable</span></div>
  </div>
  <div class="card">
    <div class="lab">Estimated net per month</div>
    <div class="net">$5,025.28</div>
    <div class="sub">$5,546.67 gross - $521.39 deductions</div>
    <div class="split">
      <i style="width:62.5%;background:#f3f1ea"></i>
      <i style="width:11.7%;background:#6ee7b7"></i>
      <i style="width:3.1%;background:#9ca3af"></i>
      <i style="width:18.8%;background:#d8b36b"></i>
      <i style="width:3.9%;background:#5b6472"></i>
    </div>
    <div class="rows">
      <div class="row"><span class="dot" style="background:#f3f1ea"></span>Regular hours <b>62.5%</b></div>
      <div class="row"><span class="dot" style="background:#6ee7b7"></span>Overtime <b>11.7%</b></div>
      <div class="row"><span class="dot" style="background:#d8b36b"></span>Holiday <b>18.8%</b></div>
    </div>
    <div class="foot">wlalsrb1109-ctrl.github.io/shift-pay-calculator</div>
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
        page.wait_for_timeout(250)
        page.screenshot(path=OUT, clip={"x": 0, "y": 0, "width": 1200, "height": 630})
        browser.close()
    print("wrote %s (%d bytes)" % (OUT, os.path.getsize(OUT)))


if __name__ == "__main__":
    main()
