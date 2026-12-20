import {
  handleRiddleHealthRequest,
  handleRiddlePostRequest,
} from '../server/openrouterRiddle.ts';

export async function GET(): Promise<Response> {
  return handleRiddleHealthRequest(process.env);
}

export async function POST(request: Request): Promise<Response> {
  return handleRiddlePostRequest(request, { env: process.env });
}
