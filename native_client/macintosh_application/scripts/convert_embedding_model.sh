#!/bin/bash
# Converts Microsoft's multilingual-e5-small (MIT License) to Core ML for DocumentEmbedding, on the Mac:
#   scripts/execute_on_macintosh.sh native_client/macintosh_application/scripts/convert_embedding_model.sh
# The Python environment and the downloaded weights stay in ~/embedding_model_conversion. The model package,
# its compiled form, and the tokenizer files go to build/embedding_model, which git ignores. The reference
# fixture the Swift test compares with is written into native_client/document_embedding_tests; copy it back
# with scp and commit it. The revision of the model is pinned in convert_embedding_model.py.
set -euo pipefail
export PATH="/opt/homebrew/bin:$PATH"
cd "$(dirname "$0")/.."

conversion_directory="$HOME/embedding_model_conversion"
environment="$conversion_directory/python_environment"
output_directory="build/embedding_model"

if [ ! -x "$environment/bin/python" ]; then
	uv venv --quiet --python /opt/homebrew/bin/python3.12 "$environment"
fi
uv pip install --quiet --python "$environment/bin/python" \
	coremltools==9.0 torch==2.7.0 transformers==4.53.3 tokenizers==0.21.4 huggingface_hub==0.34.4 \
	safetensors==0.6.2 numpy==2.2.6

HF_HOME="$conversion_directory/hugging_face" TOKENIZERS_PARALLELISM=false \
	"$environment/bin/python" -I scripts/convert_embedding_model.py \
	--output-directory "$output_directory" \
	--fixture ../document_embedding_tests/reference_embeddings.json

rm -rf "$output_directory/DocumentEmbedding.mlmodelc"
xcrun coremlcompiler compile "$output_directory/DocumentEmbedding.mlpackage" "$output_directory" >/dev/null
du -sh "$output_directory/DocumentEmbedding.mlpackage" "$output_directory/DocumentEmbedding.mlmodelc"
