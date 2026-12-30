// All scores are positive. Round only for display, including in CSV exports.
export function displayScore(value, decimals) {
  // Shift the decimal point without turning e.g. 4.145 into 414.49999999999994.
  const shifted = Number(`${value}e${decimals}`);
  return (Math.round(shifted) / 10 ** decimals).toFixed(decimals);
}

export function buildLeaderboard(tasks) {
  const { scale, decimals, dimensions } = tasks[0].data.method;
  const models = new Map();
  for (const task of tasks) {
    for (const sample of task.data.samples) {
      const { id, name, brandInfo } = sample;
      if (!models.has(id)) models.set(id, { id, name, brandInfo, results: new Map() });
      models.get(id).results.set(task, sample);
    }
  }

  const samples = [...models.values()];
  for (const model of samples) {
    const results = [...model.results.values()];
    model.scores = {};
    let total = 0;
    for (const { id } of dimensions) {
      const sum = results.reduce((value, sample) => value + sample.scores[id], 0);
      model.scores[id] = sum / results.length;
      total += sum;
    }
    // The eight means share a denominator. Divide once to keep ties exact even for thirds.
    model.mean = total / (results.length * dimensions.length);
    model.display_score = displayScore(model.mean, decimals);
  }
  samples.sort((a, b) => b.mean - a.mean);
  // Task-specific items (e.g. ball vs. backpack) belong only on their own boards.
  const metrics = dimensions.map((dim) => ({ ...dim, subitems: [] }));
  return { samples, tasks, method: { scale, decimals, dimensions: metrics } };
}
