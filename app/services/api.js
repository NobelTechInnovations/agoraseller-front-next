let BASE_URL = process.env.NEXT_PUBLIC_API_URL;

import axios from "axios";
import axiosInstance from "../utils/axios";

/**
 * Send OTP to the provided phone number
 * @param {string} phone - Phone number (10-15 digits)
 * @returns {Promise} - API response
*/
export const sendOTP = async (phone) => {
  try {

    const response = await axios.post(`${BASE_URL}/v1/seller/user/request-otp`, {
      phone,
    });

    return await response.data;
  } catch (error) {
    console.error("Error sending OTP:", error);
    throw error;
  }
};

/**
 * Verify OTP for the provided phone number
 * @param {string} phone - Phone number
 * @param {string} otp - OTP to verify
 * @returns {Promise} - API response
 */
export const verifyOTP = async (phone, otp) => {
  try {
    const response = await axios.post(`${BASE_URL}/v1/seller/user/verify-otp`, {
      phone,
      otp,
    });

    return response.data;
  } catch (error) {
    console.error("Error verifying OTP:", error);
    throw error;
  }
};

/**
 * Sign-up step 1: the signed-in seller's name, email and password.
 * The account itself was made when the phone's code was entered.
 * @param {{ name: string, email: string, password: string }} sellerData
 * @returns {Promise} - API response; rejects when the API refuses
 */
export const registerSeller = async (sellerData) => {
  const response = await axiosInstance.post(`${BASE_URL}/v1/seller/user/register`, sellerData);
  return response.data;
};

/**
 * Add bank details for the seller
 * @param {object} bankDetails - Bank account details
 * @param {string} token - Authentication token
 * @returns {Promise} - API response
 */
export const addBankDetails = async (bankDetails) => {
  try {
    const response = await axiosInstance.post(`${BASE_URL}/v1/seller/user/add-bank-details`, bankDetails);
    return await response.data;
  } catch (error) {
    console.error("Error adding bank details:", error);
    throw error;
  }
};

/**
 * Add warehouse/pickup address for the seller
 * @param {object} warehouseData - Warehouse details
 * @param {string} token - Authentication token
 * @returns {Promise} - API response
 */
export const addWarehouse = async (warehouseData, token) => {
  try {
    const response = await fetch(`${BASE_URL}/v1/seller/user/add-warehouse`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${token}`
      },
      body: JSON.stringify(warehouseData),
    });

    return await response.json();
  } catch (error) {
    console.error("Error adding warehouse:", error);
    throw error;
  }
};

/**
 * Complete seller profile with business details
 * @param {object} businessData - Business details including name, address, pincode, etc.
 * @param {string} token - Authentication token
 * @returns {Promise} - API response
 */
export const completeBusinessProfile = async (businessData) => {
  try {
    const response = await axiosInstance.post(`${BASE_URL}/v1/seller/user/business-data`, businessData);

    return await response.data;
  } catch (error) {
    console.error("Error completing business profile:", error);
    throw error;
  }
};

// Export other API methods as needed 