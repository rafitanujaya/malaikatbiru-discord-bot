import type { ConfigurationService } from "../../modules/configurations/services/configuration.service.js";

export interface ApplicationServices {
  readonly configuration: ConfigurationService;
}