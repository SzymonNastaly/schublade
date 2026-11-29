"""Converts multilingual-e5-small to the Core ML model that DocumentEmbedding loads.

Run through convert_embedding_model.sh, which prepares the environment. The script downloads the model at
MODEL_REVISION, traces the encoder with mean pooling and L2 normalisation inside, converts it to an ML Program,
checks every reference text against the PyTorch reference, and writes the model package, the tokenizer files,
and the reference fixture that the Swift test compares with.

Model: intfloat/multilingual-e5-small, MIT License, https://huggingface.co/intfloat/multilingual-e5-small
"""

import argparse
import json
import pathlib
import shutil

import coremltools
import numpy
import torch
from huggingface_hub import snapshot_download
from transformers import AutoModel, AutoTokenizer

MODEL_REPOSITORY = "intfloat/multilingual-e5-small"
MODEL_REVISION = "614241f622f53c4eeff9890bdc4f31cfecc418b3"
MODEL_LICENSE = "MIT"
# One fixed shape of the model's full 512 tokens: a first page fills most of it, and a fixed shape is what the
# Neural Engine runs.
SEQUENCE_LENGTH = 512
EMBEDDING_DIMENSION = 384
MODEL_PACKAGE_NAME = "DocumentEmbedding.mlpackage"
TOKENIZER_FILES = ["tokenizer.json", "tokenizer_config.json"]
MINIMUM_COSINE_SIMILARITY = 0.99

LONG_GERMAN_PARAGRAPHS = [
    "§ 1 Mietsache. Der Vermieter vermietet dem Mieter zu Wohnzwecken die im zweiten Obergeschoss rechts gelegene "
    "Wohnung in der Lindenstraße 14, bestehend aus drei Zimmern, einer Küche, einem Bad mit WC, einem Flur und "
    "einem Balkon. Die Wohnfläche beträgt 78,5 m². Mitvermietet sind ein Kellerabteil sowie die Mitbenutzung des "
    "Trockenbodens und des Fahrradraums nach Maßgabe der Hausordnung.",
    "§ 2 Mietzeit. Das Mietverhältnis beginnt am 1. Oktober 2026 und läuft auf unbestimmte Zeit. Es kann von "
    "beiden Seiten unter Einhaltung der gesetzlichen Fristen schriftlich gekündigt werden. Für die Rechtzeitigkeit "
    "der Kündigung kommt es nicht auf die Absendung, sondern auf den Zugang des Kündigungsschreibens an.",
    "§ 3 Miete und Nebenkosten. Die monatliche Grundmiete beträgt 845,00 €. Daneben zahlt der Mieter eine "
    "Vorauszahlung auf die Betriebskosten von 190,00 € sowie auf die Heiz- und Warmwasserkosten von 95,00 €. "
    "Über die Vorauszahlungen wird jährlich abgerechnet; Nachzahlungen und Guthaben sind innerhalb von dreißig "
    "Tagen nach Zugang der Abrechnung auszugleichen.",
    "§ 4 Kaution. Der Mieter leistet eine Sicherheit in Höhe von drei Grundmieten, also 2.535,00 €. Er ist "
    "berechtigt, die Kaution in drei gleichen monatlichen Teilzahlungen zu erbringen. Der Vermieter legt die "
    "Kaution getrennt von seinem Vermögen bei einem Kreditinstitut zu dem für Spareinlagen mit dreimonatiger "
    "Kündigungsfrist üblichen Zinssatz an.",
    "§ 5 Schönheitsreparaturen und Instandhaltung. Der Mieter verpflichtet sich, die Mieträume pfleglich zu "
    "behandeln und Schäden unverzüglich anzuzeigen. Bauliche Veränderungen, insbesondere Um- und Einbauten, "
    "Installationen und das Anbringen von Außenantennen, darf der Mieter nur mit vorheriger schriftlicher "
    "Zustimmung des Vermieters vornehmen.",
]

# Each text exercises one part of the tokenizer or the model: umlauts and the euro sign, a short query, an umlaut
# decomposed as macOS file names store it, runs of spaces and a tab, ligatures and superscripts that the
# normaliser rewrites, and a text that the sequence length truncates.
REFERENCE_TEXTS = [
    (
        "passage",
        "Sehr geehrte Frau Müller,\n\nanbei erhalten Sie Ihre Stromrechnung für den Abrechnungszeitraum "
        "01.03.2026 bis 31.03.2026. Der Rechnungsbetrag von 84,20 € wird am 15.04.2026 von Ihrem Konto "
        "abgebucht.\n\nMit freundlichen Grüßen\nIhre Stadtwerke",
    ),
    ("query", "user manual for a dishwasher"),
    ("query", "Kündigung des Mietvertrags, Hauptstraße 12"),
    (
        "passage",
        "Abstract.  We study the convergence of stochastic gradient descent for over-parameterised neural "
        "networks.\tUnder a smoothness assumption we prove that the iterates reach a global minimum at a linear "
        "rate, and we confirm the bound on three image classification benchmarks. Section 2 states the "
        "assumptions, Section 3 gives the proof, and Section 4 reports the experiments.",
    ),
    (
        "passage",
        "Datasheet. The converter reaches an eﬃciency of 94 % at 3.3 V and ½ load, dissipates at most 0.8 W per "
        "cm², and operates from −40 °C to +85 °C. See ﬁgure 7 for the derating curve.",
    ),
    ("passage", "\n\n".join(LONG_GERMAN_PARAGRAPHS * 2)),
]


class SentenceEmbedding(torch.nn.Module):
    """The encoder followed by the pooling of the model's sentence-transformers configuration (modules.json)."""

    def __init__(self, encoder):
        super().__init__()
        self.encoder = encoder

    def forward(self, input_ids, attention_mask):
        # Transformers masks padding with the lowest Float32, which is infinite in Float16 and turned every
        # embedding of the Float16 model into another (cosine 0.47). -10,000 masks as completely in both.
        additive_mask = (1.0 - attention_mask[:, None, None, :].to(torch.float32)) * -1e4
        hidden_states = self.encoder.encoder(
            self.encoder.embeddings(input_ids=input_ids), attention_mask=additive_mask
        ).last_hidden_state
        mask = attention_mask.unsqueeze(-1).to(hidden_states.dtype)
        mean = (hidden_states * mask).sum(dim=1) / mask.sum(dim=1).clamp(min=1.0)
        return torch.nn.functional.normalize(mean, p=2.0, dim=1)


def padded_inputs(token_identifiers):
    count = len(token_identifiers)
    identifiers = numpy.full((1, SEQUENCE_LENGTH), 1, dtype=numpy.int32)
    identifiers[0, :count] = token_identifiers
    mask = numpy.zeros((1, SEQUENCE_LENGTH), dtype=numpy.int32)
    mask[0, :count] = 1
    return identifiers, mask


def cosine_similarity(first, second):
    return float(numpy.dot(first, second) / (numpy.linalg.norm(first) * numpy.linalg.norm(second)))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output-directory", type=pathlib.Path, required=True)
    parser.add_argument("--fixture", type=pathlib.Path, required=True)
    arguments = parser.parse_args()

    source = pathlib.Path(
        snapshot_download(
            MODEL_REPOSITORY,
            revision=MODEL_REVISION,
            allow_patterns=["config.json", "model.safetensors", *TOKENIZER_FILES, "special_tokens_map.json"],
        )
    )
    tokenizer = AutoTokenizer.from_pretrained(source)
    encoder = AutoModel.from_pretrained(source, attn_implementation="eager", torch_dtype=torch.float32).eval()
    references = []
    for role, text in REFERENCE_TEXTS:
        prefixed = f"{role}: {text}"
        untruncated = tokenizer(prefixed)["input_ids"]
        token_identifiers = tokenizer(prefixed, truncation=True, max_length=SEQUENCE_LENGTH)["input_ids"]
        # The reference reads the tokens unpadded through Transformers' own forward pass, so it shares neither
        # the padding nor the mask of the converted model.
        with torch.no_grad():
            hidden_states = encoder(input_ids=torch.tensor([token_identifiers])).last_hidden_state[0]
            embedding = torch.nn.functional.normalize(hidden_states.mean(dim=0), p=2.0, dim=0)
        references.append((role, text, len(untruncated), token_identifiers, embedding.numpy()))
    if not any(count > SEQUENCE_LENGTH for _, _, count, _, _ in references):
        raise SystemExit("No reference text exceeds the sequence length, so truncation goes untested.")

    example_identifiers, example_mask = padded_inputs(references[0][3])
    with torch.no_grad():
        example = (torch.from_numpy(example_identifiers).long(), torch.from_numpy(example_mask).long())
        traced = torch.jit.trace(SentenceEmbedding(encoder).eval(), example)
    # Float16 weights and arithmetic. Weights quantized to int8 per channel kept a cosine of 0.9998 at half the
    # size, but Core ML ended the process in MPSGraph whenever the GPU ran them (macOS 26.6, 2026-11-29).
    model = coremltools.convert(
        traced,
        convert_to="mlprogram",
        minimum_deployment_target=coremltools.target.macOS14,
        compute_precision=coremltools.precision.FLOAT16,
        inputs=[
            coremltools.TensorType(name="input_ids", shape=(1, SEQUENCE_LENGTH), dtype=numpy.int32),
            coremltools.TensorType(name="attention_mask", shape=(1, SEQUENCE_LENGTH), dtype=numpy.int32),
        ],
        outputs=[coremltools.TensorType(name="embedding", dtype=numpy.float32)],
    )
    model.author = "Microsoft (intfloat/multilingual-e5-small), converted by Schublade"
    model.license = MODEL_LICENSE
    model.version = MODEL_REVISION
    model.short_description = "Mean-pooled, L2-normalised multilingual-e5-small embedding of 512 tokens"

    failures = []
    for index, (role, _, count, token_identifiers, embedding) in enumerate(references):
        identifiers, mask = padded_inputs(token_identifiers)
        converted = model.predict({"input_ids": identifiers, "attention_mask": mask})["embedding"][0]
        similarity = cosine_similarity(converted, embedding)
        print(f"reference text {index} ({role}, {count} tokens untruncated): cosine {similarity:.6f}")
        if similarity < MINIMUM_COSINE_SIMILARITY:
            failures.append(index)
    if failures:
        raise SystemExit(f"The converted model departs from the reference for texts {failures}.")

    arguments.output_directory.mkdir(parents=True, exist_ok=True)
    package = arguments.output_directory / MODEL_PACKAGE_NAME
    if package.exists():
        shutil.rmtree(package)
    model.save(str(package))
    for name in TOKENIZER_FILES:
        shutil.copyfile(source / name, arguments.output_directory / name)

    fixture = {
        "model": MODEL_REPOSITORY,
        "revision": MODEL_REVISION,
        "sequenceLength": SEQUENCE_LENGTH,
        "texts": [
            {
                "role": role,
                "text": text,
                "tokenIdentifiers": token_identifiers,
                "embedding": [round(float(value), 4) for value in embedding],
            }
            for role, text, _, token_identifiers, embedding in references
        ],
    }
    if any(len(entry["embedding"]) != EMBEDDING_DIMENSION for entry in fixture["texts"]):
        raise SystemExit("A reference embedding does not have 384 components.")
    arguments.fixture.parent.mkdir(parents=True, exist_ok=True)
    arguments.fixture.write_text(json.dumps(fixture, ensure_ascii=False, separators=(",", ":")) + "\n")


if __name__ == "__main__":
    main()
