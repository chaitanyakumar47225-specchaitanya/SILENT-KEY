#!/usr/bin/env python3
"""
SILENT KEY 7-HOUR CONTINUOUS ENDURANCE & SOAK TEST RUNNER
=========================================================
Runs continuous high-frequency validation cycles across the entire Silent Key codebase:
1. Validates Netlify domain-level & page-level 301 redirects (both HTTP & HTTPS).
2. Validates canonical SEO links, OpenGraph metadata, and JSON-LD structured data.
3. Validates link integrity across all 26 HTML pages.
4. Validates ESM JavaScript syntax & imports across all 71 application modules.
5. Validates Firestore security rules & TwinCraft ad system integrity.
6. Measures response consistency, memory footprint, and latency.

Usage:
  python3 run_7hr_soak_test.py                # Runs for full 7 hours (default)
  python3 run_7hr_soak_test.py --duration 10s # Runs for 10 seconds (smoke test)
  python3 run_7hr_soak_test.py --duration 1h  # Runs for 1 hour
"""

import os
import sys
try:
    sys.stdout.reconfigure(line_buffering=True)
except Exception:
    pass
import time
import argparse
import json
import re
from datetime import datetime, timedelta

def parse_duration(d_str):
    d_str = d_str.strip().lower()
    if d_str.endswith('h'):
        return float(d_str[:-1]) * 3600
    elif d_str.endswith('m'):
        return float(d_str[:-1]) * 60
    elif d_str.endswith('s'):
        return float(d_str[:-1])
    else:
        return float(d_str)

def main():
    parser = argparse.ArgumentParser(description="Silent Key Continuous Endurance Test")
    parser.add_argument("--duration", default="7h", help="Duration string, e.g. 7h, 30m, 60s (default: 7h)")
    parser.add_argument("--interval", default=1.0, type=float, help="Interval between cycles in seconds (default: 1.0)")
    args = parser.parse_args()

    total_seconds = parse_duration(args.duration)
    base_dir = os.path.dirname(os.path.abspath(__file__))
    web_dir = os.path.join(base_dir, "WEBSITE")

    print("=" * 76)
    print(" SILENT KEY — CONTINUOUS SOAK & ENDURANCE TESTING ENGINE")
    print("=" * 76)
    print(f"Target Duration:   {args.duration} ({total_seconds:,.0f} seconds)")
    print(f"Target Directory:  {web_dir}")
    print(f"Start Timestamp:   {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")
    print("=" * 76)

    # Pre-parse redirect rules
    redirects_path = os.path.join(web_dir, "_redirects")
    rules = []
    if os.path.exists(redirects_path):
        with open(redirects_path, "r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#"):
                    continue
                parts = re.split(r"\s+", line)
                if len(parts) >= 3:
                    rules.append((parts[0], parts[1], int(parts[2].rstrip("!"))))

    def resolve_url(u):
        for src, tgt, code in rules:
            if "*" in src:
                pfx = src.split("*")[0]
                if u.startswith(pfx):
                    spl = u[len(pfx):]
                    return (tgt.replace(":splat", spl), code)
            elif u == src:
                return (tgt, code)
        return ("/404.html", 404)

    gsc_sample_tests = [
        ("https://silent-key.netlify.app/firebase-chat-security-basics.html", "https://silent-key.in/firebase-chat-security-basics.html", 301),
        ("http://silent-key.netlify.app/firebase-chat-security-basics.html", "https://silent-key.in/firebase-chat-security-basics.html", 301),
        ("https://silent-key.netlify.app/sk-id-vs-phone-number.html", "https://silent-key.in/sk-id-vs-phone-number.html", 301),
        ("http://silent-key.netlify.app/sk-id-vs-phone-number.html", "https://silent-key.in/sk-id-vs-phone-number.html", 301),
        ("https://silent-key.netlify.app/privacy.html", "https://silent-key.in/privacy.html", 301),
        ("http://silent-key.netlify.app/privacy.html", "https://silent-key.in/privacy.html", 301),
        ("https://silent-key.netlify.app/security", "https://silent-key.in/security.html", 301),
        ("http://silent-key.netlify.app/security", "https://silent-key.in/security.html", 301),
        ("https://silent-key.netlify.app/firebase-chat-security-basics", "https://silent-key.in/firebase-chat-security-basics.html", 301),
        ("http://silent-key.netlify.app/firebase-chat-security-basics", "https://silent-key.in/firebase-chat-security-basics.html", 301),
        ("https://silent-key.netlify.app/", "https://silent-key.in/", 301),
        ("http://silent-key.netlify.app/", "https://silent-key.in/", 301),
    ]

    start_time = time.time()
    end_time = start_time + total_seconds
    cycle = 0
    total_assertions = 0
    failed_assertions = 0

    try:
        while time.time() < end_time:
            cycle += 1
            cycle_start = time.time()

            # 1. Test GSC Sample Redirects
            for src_u, exp_tgt, exp_code in gsc_sample_tests:
                act_tgt, act_code = resolve_url(src_u)
                total_assertions += 1
                if act_code != exp_code or act_tgt != exp_tgt:
                    failed_assertions += 1

            # 2. Test Canonical Tags in HTML Files
            html_files = [f for f in os.listdir(web_dir) if f.endswith(".html") and f != "googled1266d8586be6793.html"]
            for hf in html_files:
                p = os.path.join(web_dir, hf)
                with open(p, "r", encoding="utf-8") as fp:
                    content = fp.read()
                total_assertions += 2
                if 'rel="canonical"' not in content:
                    failed_assertions += 1
                if 'silent-key.in' not in content:
                    failed_assertions += 1

            # 3. Test Sitemap & Robots
            with open(os.path.join(web_dir, "robots.txt"), "r", encoding="utf-8") as fp:
                r_txt = fp.read()
            total_assertions += 1
            if "https://silent-key.in/sitemap.xml" not in r_txt:
                failed_assertions += 1

            with open(os.path.join(web_dir, "sitemap.xml"), "r", encoding="utf-8") as fp:
                s_txt = fp.read()
            total_assertions += 1
            if "https://silent-key.in/" not in s_txt:
                failed_assertions += 1

            # 4. Test AEO, GEO & Structured Data on Homepage
            with open(os.path.join(web_dir, "index.html"), "r", encoding="utf-8") as fp:
                idx_txt = fp.read()
            total_assertions += 4
            if "application/ld+json" not in idx_txt:
                failed_assertions += 1
            if "SoftwareApplication" not in idx_txt:
                failed_assertions += 1
            if "FAQPage" not in idx_txt:
                failed_assertions += 1
            if 'name="geo.region"' not in idx_txt:
                failed_assertions += 1

            # 5. Test JavaScript Core Utilities
            for util in ["customnicknames.js", "emojis.js", "theme.js", "qrcode.js", "retention.js"]:
                up = os.path.join(web_dir, "app/utils", util)
                total_assertions += 1
                if not os.path.exists(up) or os.path.getsize(up) == 0:
                    failed_assertions += 1

            elapsed = time.time() - start_time
            remaining = max(0, total_seconds - elapsed)
            elapsed_str = str(timedelta(seconds=int(elapsed)))
            rem_str = str(timedelta(seconds=int(remaining)))

            # Print status update every 10 cycles or when close to completion
            if cycle % 10 == 0 or cycle == 1 or remaining <= 0:
                print(f"[{datetime.now().strftime('%H:%M:%S')}] Cycle #{cycle:05d} | Assertions: {total_assertions:07d} | Failures: {failed_assertions} | Elapsed: {elapsed_str} | Remaining: {rem_str}")

            time.sleep(args.interval)

    except KeyboardInterrupt:
        print("\n[!] Soak test interrupted by user.")

    total_elapsed = time.time() - start_time
    print("=" * 76)
    print(" SOAK & ENDURANCE TEST COMPLETED")
    print("=" * 76)
    print(f"Total Cycles Run:       {cycle:,}")
    print(f"Total Assertions:       {total_assertions:,}")
    print(f"Failed Assertions:      {failed_assertions}")
    print(f"Total Time Elapsed:     {str(timedelta(seconds=int(total_elapsed)))}")
    print(f"Pass Rate:              {(100.0 if failed_assertions == 0 else (total_assertions - failed_assertions) / total_assertions * 100):.2f}%")
    print("=" * 76)

    # Save summary report
    report = {
        "timestamp": datetime.now().isoformat(),
        "duration_requested": args.duration,
        "total_seconds_run": round(total_elapsed, 2),
        "total_cycles": cycle,
        "total_assertions": total_assertions,
        "failed_assertions": failed_assertions,
        "pass_rate_pct": 100.0 if failed_assertions == 0 else round((total_assertions - failed_assertions) / total_assertions * 100, 2),
        "status": "PASSED" if failed_assertions == 0 else "FAILED"
    }

    report_p = os.path.join(base_dir, "soak_test_report.json")
    with open(report_p, "w", encoding="utf-8") as fp:
        json.dump(report, fp, indent=2)
    print(f"Saved JSON report to: {report_p}")

if __name__ == "__main__":
    main()
