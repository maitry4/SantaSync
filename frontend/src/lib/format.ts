export function formatCurrency(amount: number | string, currency = 'INR'): string {
  const num = Number(amount)
  if (!Number.isFinite(num)) {
    return `${currency} ${amount}`
  }
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: num % 1 === 0 ? 0 : 2,
    }).format(num)
  } catch {
    return `${currency} ${num}`
  }
}

export function formatBudgetForQuery(amount: number | string): string {
  const num = Number(amount)
  if (!Number.isFinite(num)) return String(amount)
  return num % 1 === 0 ? String(Math.round(num)) : String(num)
}

export function formatDate(dateStr: string): string {
  const parsed = new Date(`${dateStr}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return dateStr
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export function openAmazonGiftSearch(
  wishlistItemName: string | null | undefined,
  budget: number | string,
  currency = 'INR',
): void {
  const cleanBudget = formatBudgetForQuery(budget)
  const symbol = currency.toUpperCase() === 'INR' ? '₹' : `${currency.toUpperCase()} `
  const baseTerm = wishlistItemName?.trim() ? wishlistItemName.trim() : 'Gift ideas'
  const query = `${baseTerm} under ${symbol}${cleanBudget}`
  const amazonUrl = `https://www.amazon.in/s?k=${encodeURIComponent(query)}`
  window.open(amazonUrl, '_blank', 'noopener,noreferrer')
}
