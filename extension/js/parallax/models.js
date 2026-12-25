// The AI models. They are too big to ship with the panel, so they are downloaded
// once and kept outside it, where updating the panel leaves them alone.
(() => {
  const Setsuna = (globalThis.Setsuna ??= {});
  const { files } = Setsuna.host;

  // The addresses name an exact revision, and the checksum is of that file.
  const MODELS = {
    // Depth Anything V2 Small, Apache 2.0
    depth: {
      file: "depth-anything-v2-small-fp16.onnx",
      url:
        "https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/4472b7362082ad9968fee890ca0f1e5aca36b93d/onnx/model_fp16.onnx",
      size: 49642442,
      sha256: "2df6223f206b5164e21f664ace61dabeb9bb6a49b8b5a3e00510b4807d0f5b04",
    },
    // LaMa, Apache 2.0
    repaint: {
      file: "lama-fp32.onnx",
      url: "https://huggingface.co/Carve/LaMa-ONNX/resolve/c3c0c9e468934d62e79c329e35d82dd09ff8c444/lama_fp32.onnx",
      size: 208044816,
      sha256: "1faef5301d78db7dda502fe59966957ec4b79dd64e16f03ed96913c7a4eb68d6",
    },
  };

  const path = ({ file }) => `${files.dataFolder()}/models/${file}`;
  const missing = () => Object.values(MODELS).filter((model) => files.size(path(model)) !== model.size);
  const bytes = (models) => models.reduce((total, { size }) => total + size, 0);

  const ready = () => missing().length === 0;
  const downloadSize = () => bytes(missing());

  // progress gets a number from 0 to 1.
  async function download(progress, signal) {
    const wanted = missing();
    const total = bytes(wanted);
    let before = 0;
    for (const model of wanted) {
      await files.download(
        model.url,
        path(model),
        model.sha256,
        (received) => progress((before + received) / total),
        signal,
      );
      before += model.size;
    }
  }

  const read = () => Object.fromEntries(Object.entries(MODELS).map(([name, model]) => [name, files.read(path(model))]));

  Setsuna.models = { ready, downloadSize, download, read };
})();
