import { withApiRateLimit } from "@/lib/apiRateLimit";
import { NextRequest, NextResponse } from "next/server";
import { authenticateSprint8Request, requireSprint8Role } from "@/lib/sprint8Authorization";
import { getHospitalSettings, saveHospitalSettings } from "@/services/administrationService";
import { UserRole } from "@/types";
import { successResponse } from "@/utils/apiResponse";
import { readSprint8Body, sprint8FailureResponse, sprint8ServerError } from "@/utils/sprint8ApiResponse";

async function GETHandler (request: NextRequest): Promise<NextResponse> {
  const auth = await authenticateSprint8Request(request);
  if (!auth.authorized) return auth.response;
  const denied = requireSprint8Role(auth.actor, [UserRole.ADMIN]);
  if (denied) return denied;
  try {
    const result = await getHospitalSettings(auth.actor);
    if (!result.success) return sprint8FailureResponse(result);
    return successResponse("Hospital settings retrieved.", { settings: result.value });
  } catch (error) {
    return sprint8ServerError("[GET /api/admin/settings]", "Unable to retrieve hospital settings.", error);
  }
}

async function PUTHandler (request: NextRequest): Promise<NextResponse> {
  const auth = await authenticateSprint8Request(request);
  if (!auth.authorized) return auth.response;
  const denied = requireSprint8Role(auth.actor, [UserRole.ADMIN]);
  if (denied) return denied;
  const body = await readSprint8Body(request);
  if (!body.success) return body.response;
  try {
    const result = await saveHospitalSettings(body.body, auth.actor);
    if (!result.success) return sprint8FailureResponse(result);
    return successResponse("Hospital settings saved.", { settings: result.value });
  } catch (error) {
    return sprint8ServerError("[PUT /api/admin/settings]", "Unable to save hospital settings.", error);
  }
}


export const GET = withApiRateLimit(GETHandler);
export const PUT = withApiRateLimit(PUTHandler);
