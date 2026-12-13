// The region (map) currently played. Provided by App (local games) or by the online room.

import { createContext, useContext } from "react";
import { DEFAULT_REGION, type RegionId } from "../config/regions";

const RegionContext = createContext<RegionId>(DEFAULT_REGION);

export const RegionProvider = RegionContext.Provider;
export const useRegion = (): RegionId => useContext(RegionContext);
