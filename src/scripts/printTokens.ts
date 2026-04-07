import { authService } from "../services/authService";

console.log(JSON.stringify(authService.getDemoTokens(), null, 2));
