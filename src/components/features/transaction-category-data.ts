import { getBeneficiaryService, type BeneficiaryView } from "@/server/services/beneficiaries";
import { getWalletService, type WalletView } from "@/server/services/wallets";

export interface CategoryMaps {
  walletCategories: Map<string, string>;
  beneficiaryCategories: Map<string, string>;
}

/**
 * Categories are not embedded in the transaction API payload, so look them up
 * from the user's own wallets/beneficiaries. Category display is cosmetic:
 * failures fall back to honest type labels instead of breaking the feed.
 */
export async function loadCategoryMaps(userId: string): Promise<CategoryMaps> {
  const [wallets, beneficiaries] = await Promise.all([
    getWalletService()
      .list(userId, { includeArchived: true })
      .catch((): WalletView[] => []),
    Promise.resolve()
      .then(() => getBeneficiaryService().list(userId, { includeArchived: true }))
      .catch((): BeneficiaryView[] => []),
  ]);

  return {
    walletCategories: new Map(wallets.map((wallet) => [wallet.id, wallet.category])),
    beneficiaryCategories: new Map(
      beneficiaries.map((beneficiary) => [beneficiary.id, beneficiary.category]),
    ),
  };
}
