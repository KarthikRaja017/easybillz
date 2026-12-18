"""Run: python seed.py  (SEED_PASSWORD env, dev default documented in README)"""
from app.seed import seed

if __name__ == "__main__":
    print(seed())
