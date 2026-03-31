import sys, re
with open('worker.py', 'r', encoding='utf-8') as f:
    code = f.read()

match = re.search(r'sandbox_payload = f"""(.*?)"""', code, re.DOTALL)
payload = match.group(1)
lines = payload.split('\n')
with open('dump.txt', 'w', encoding='utf-8') as out:
    for i, line in enumerate(lines, 1):
        if 50 <= i <= 80:
            out.write(f"{i:03d}: {line}\n")
