import { submitFirmLead } from '../../../lib/firm-leads'

export const runtime = 'nodejs'
export async function POST(request: Request) {
  return submitFirmLead(request)
}
