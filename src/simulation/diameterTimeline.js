const summaryBuckets = 32

export function summarizeDiameterTimeline(diameters, loggingDt) {
  const bucketSize = diameters.length <= 2 * summaryBuckets + 2 ? 1 : Math.ceil(diameters.length / summaryBuckets)
  const indices = new Set()
  let first = -1
  let latest = -1

  for (let start = 0; start < diameters.length; start += bucketSize) {
    const end = Math.min(start + bucketSize, diameters.length)
    const midpoint = (start + end - 1) / 2
    let min = -1
    let max = -1
    let middle = -1

    for (let index = start; index < end; index++) {
      const diameter = diameters[index]
      if (diameter === null) continue
      if (first === -1) first = index
      latest = index
      if (min === -1 || diameter < diameters[min]) min = index
      if (max === -1 || diameter > diameters[max]) max = index
      if (middle === -1 || Math.abs(index - midpoint) < Math.abs(middle - midpoint)) middle = index
    }

    if (min === -1) continue
    if (min === max) indices.add(middle)
    else {
      indices.add(min)
      indices.add(max)
    }
  }

  if (first === -1) return []
  indices.add(first)
  indices.add(latest)
  return [...indices].sort((a, b) => a - b).map((index) => ({
    time: Number((index * loggingDt).toPrecision(15)),
    diameter: diameters[index],
  }))
}
