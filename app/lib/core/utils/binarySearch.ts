export function binarySearch(target: number, arr: number[]): number {
    let low = 0;
    let high = arr.length - 1;

    while (low <= high) {
        const mid = (low + high) >>> 1;
        if (arr[mid] === target) return mid;
        if (arr[mid]! < target) low = mid + 1;
        else high = mid - 1;
    }
    return -1;
}

/**
 * Finds the largest index whose value is less than or equal to `target`.
 * Returns `0` when the array is empty or `target` is below the first entry.
 */
export function findFloorIndex(sortedValues: number[], target: number): number {
    if (sortedValues.length === 0 || target <= sortedValues[0]!) {
        return 0;
    }

    let low = 0;
    let high = sortedValues.length - 1;

    while (low <= high) {
        const mid = (low + high) >>> 1;
        if (sortedValues[mid]! <= target) {
            low = mid + 1;
        } else {
            high = mid - 1;
        }
    }

    return Math.max(0, high);
}
