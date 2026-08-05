function findLargestSubsetToTarget(numbers, currentAmount, targetTotal) {
  const n = numbers.length;
  const totalNeeded = targetTotal - currentAmount;

  // DP table initialization
  const dp = Array.from({ length: n + 1 }, () => Array(totalNeeded + 1).fill(false));

  // Base case: A sum of 0 is always possible
  for (let i = 0; i <= n; i++) {
      dp[i][0] = true;
  }

  // Fill the DP table
  for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= totalNeeded; j++) {
          if (numbers[i - 1] <= j) {
              dp[i][j] = dp[i - 1][j] || dp[i - 1][j - numbers[i - 1]];
          } else {
              dp[i][j] = dp[i - 1][j];
          }
      }
  }

  console.log(dp)

  // If no subset adds up to the total needed, return null
  if (!dp[n][totalNeeded]) {
      return null;
  }

  // Backtrack to find the elements in the subset
  let subset = [];
  let i = n, j = totalNeeded;
  while (j > 0) {
      if (!dp[i - 1][j]) {
          subset.push(numbers[i - 1]);
          j -= numbers[i - 1];
      }
      i -= 1;
  }

  // Return the largest subset found
  return subset;
}

module.exports = {
  findLargestSubsetToTarget
}