FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1
ENV PYTHONDONTWRITEBYTECODE=1
ENV PIP_NO_CACHE_DIR=1

WORKDIR /app

COPY requirements.txt .

# Install CPU-only PyTorch to avoid unnecessary CUDA libraries.
RUN pip install --no-cache-dir torch \
    --index-url https://download.pytorch.org/whl/cpu

RUN pip install --no-cache-dir -r requirements.txt \
    && pip check \
    && python -c "import torch; assert torch.version.cuda is None, 'CUDA build detected'; print('CPU-only PyTorch:', torch.__version__)"

RUN groupadd --gid 10001 analyst \
    && useradd --uid 10001 --gid 10001 --create-home analyst

COPY --chown=analyst:analyst . .

RUN mkdir -p /app/data/processed/chroma_db /app/logs \
    && chown -R analyst:analyst /app/data /app/logs

USER analyst

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health', timeout=4)"

CMD ["python", "-m", "uvicorn", "app.api.main:app", "--host", "0.0.0.0", "--port", "8000"]
